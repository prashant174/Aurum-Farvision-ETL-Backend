const fs = require("fs");
const path = require("path");
const { ImapFlow } = require("imapflow");
const { simpleParser } = require("mailparser");

const ensureDir = (dir) => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
};

const safeName = (name = "Farvision.dat") =>
  name.replace(/[\\/:*?"<>|]/g, "_");

/**
 * Normalize filename:
 * - remove (1), (2)
 * - remove _123, -123
 * - remove _20240101 like dates
 * - keep extension same
 */
const normalizeFileName = (filename) => {
  const parsed = path.parse(filename);

  let name = parsed.name;

  name = name
    .replace(/\s*\(\d+\)$/g, "")     // (1)
    .replace(/[_-]\d+$/g, "")        // _123 or -123
    .replace(/[_-]\d{6,8}$/g, "")    // _20240101
    .replace(/\s+/g, "_");           // spaces → underscore

  return `${name}${parsed.ext}`;
};

const matchRule = (rule, fromText, subject) => {
  const okFrom =
    !rule.fromFilter || fromText.includes(rule.fromFilter.toLowerCase());
  const okSub =
    !rule.subjectKey || subject.includes(rule.subjectKey.toLowerCase());
  return okFrom && okSub;
};

async function runImapJobMulti(envCfg, cfgDb) {
  const logs = { savedFiles: [], errors: [], matchedRules: {} };

  const client = new ImapFlow({
    host: cfgDb.imapHost,
    port: Number(cfgDb.imapPort),
    secure: !!cfgDb.imapSecure,
    auth: {
      user: cfgDb.imapUser,
      pass: cfgDb.imapPass,
    },
  });

  try {
    await client.connect();

    const mailboxes = [
      ...new Set(
        [cfgDb.mailbox].concat(
          cfgDb.rules.map((r) => r.mailbox || cfgDb.mailbox)
        )
      ),
    ];

    for (const mbox of mailboxes) {
      const lock = await client.getMailboxLock(mbox || "INBOX");

      try {
        const rulesForBox = cfgDb.rules.filter(
          (r) => (r.mailbox || cfgDb.mailbox) === mbox
        );

        const maxLookback =
          rulesForBox.length > 0
            ? Math.max(...rulesForBox.map((r) => r.daysLookback || 7))
            : cfgDb.daysLookback || 7;

        const since = new Date(Date.now() - maxLookback * 86400000);
        const uids = await client.search({ since });

        for (const uid of uids.reverse()) {

          // ✅ full raw mail content
          const { content } = await client.download(uid);
          const parsed = await simpleParser(content);

          const fromText = (parsed.from?.text || "").toLowerCase();
          const subject = (parsed.subject || "").toLowerCase();

          for (const rule of rulesForBox) {
            if (!matchRule(rule, fromText, subject)) continue;

            const baseDir = rule.saveDir
              ? rule.saveDir
              : path.join(
                  cfgDb.baseSaveDir || envCfg.SAVE_DIR,
                  rule.name
                );

            ensureDir(baseDir);

            const allowed = (rule.allowedExtCsv || ".csv,.xlsx,.xls")
              .split(",")
              .map((s) => s.trim().toLowerCase());

            if (!parsed.attachments?.length) continue;

            for (const att of parsed.attachments) {

              if (!att.content) {
                logs.errors.push(
                  `Attachment content missing: ${att.filename || "unknown"}`
                );
                continue;
              }

              const rawName = safeName(att.filename || `${rule.name}.dat`);
              const ext = path.extname(rawName).toLowerCase();
              if (!allowed.includes(ext)) continue;

              // 🔥 FINAL CLEAN NAME (numbers removed)
              const finalName = normalizeFileName(rawName);
              const outPath = path.join(baseDir, finalName);

              // 🔥 overwrite if exists
              fs.writeFileSync(outPath, att.content);

              logs.savedFiles.push(outPath);
              logs.matchedRules[rule.name] =
                (logs.matchedRules[rule.name] || 0) + 1;
            }
          }
        }
      } finally {
        await client.mailboxClose();
        lock.release();
      }
    }
  } catch (err) {
    logs.errors.push(err.message || String(err));
  } finally {
    try {
      await client.logout();
    } catch {}
  }

  return logs;
}

module.exports = { runImapJobMulti };