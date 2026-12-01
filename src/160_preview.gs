// ───────────────────────────── automatic demo cutting ─────────────────────────────
// A 30-second demo is cut from the actual MP3 (around the hook when possible) and
// shipped to a small staging channel; the returned message/audio file_id is stored in
// TrackFiles so the demo can be re-sent any number of times without re-uploading.
const MP3_BITRATES_ = {
  1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
};
const MP3_RATES_ = { 1: [44100, 48000, 32000], 2: [22050, 24000, 16000], 25: [11025, 12000, 8000] };
function cutBytes_(bytes, from, to) {
  const out = [];
  for (let i = from; i < to && i < bytes.length; i++) out.push(bytes[i]);
  return out;
}
function syncSafe_(b, o) { return ((b[o] & 0x7f) << 21) | ((b[o + 1] & 0x7f) << 14) | ((b[o + 2] & 0x7f) << 7) | (b[o + 3] & 0x7f); }
// Returns per-frame info for an MP3 byte array: {offset,len,averageEnergy}
function analyzeMp3Frames_(bytes) {
  let i = 0;
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    const ver = bytes[3], flags = bytes[5];
    const size = ver === 4 ? syncSafe_(bytes, 6) : ((bytes[6] << 21) | (bytes[7] << 14) | (bytes[8] << 7) | bytes[9]);
    i = 10 + size + ((flags & 0x10) ? 10 : 0);
  }
  const frames = [];
  const limit = bytes.length - 4;
  while (i < limit) {
    if (bytes[i] !== 0xff || (bytes[i + 1] & 0xe0) !== 0xe0) { i++; continue; }
    const verBits = (bytes[i + 1] >> 3) & 0x03, layer = (bytes[i + 1] >> 1) & 0x03;
    const bri = (bytes[i + 2] >> 4) & 0x0f, sri = (bytes[i + 2] >> 2) & 0x03, pad = (bytes[i + 2] >> 1) & 0x01;
    if (verBits === 1 || layer !== 1 || bri === 0 || bri === 15 || sri === 3) { i++; continue; }
    const version = verBits === 3 ? 1 : verBits === 2 ? 2 : 25;
    const bitrate = MP3_BITRATES_[version === 1 ? 1 : 2][bri] * 1000;
    const rate = MP3_RATES_[version][sri];
    const len = (version === 1 ? Math.floor((144000 * bitrate) / rate) : Math.floor((72000 * bitrate) / rate)) + pad;
    if (len < 24) { i++; continue; }
    let energy = 0, n = 0;
    for (let k = i + 4; k < i + Math.min(len, 200); k += 3) { energy += Math.abs((bytes[k] << 24) >> 24); n++; }
    frames.push({ offset: i, len: len, energy: n ? energy / n : 0, bitrate: bitrate });
    i += len;
    if (frames.length > 4000) break;
  }
  return frames;
}
function frameIndexAt_(frames, sec) {
  let idx = 0;
  while (idx < frames.length - 1 && idx * 0.026 < sec) idx++;
  return idx;
}
function buildDemoCut_(bytes, totalSec) {
  const want = cfgNum_("DEMO_SECONDS", 30) || 30;
  const frames = analyzeMp3Frames_(bytes);
  if (frames.length < 30) return null;
  const perFrame = totalSec > 0 ? totalSec / frames.length : 0.026;
  const frameSec = perFrame > 0.005 ? perFrame : 0.026;
  const frameCount = Math.ceil(want / frameSec);
  const skipFrames = frameIndexAt_(frames, 0);
  const pct = cfgNum_("DEMO_POSITION_PCT", 30) || 30;
  let startIdx = Math.floor((frames.length - frameCount) * (pct / 100));
  const vbr = new Set(frames.map(function (f) { return f.bitrate; })).size > 1;
  if (frames.length >= frameCount + 10) {
    if (vbr) {
      const win = Math.max(8, Math.min(120, Math.floor(frames.length / 10)));
      let best = -1, bestSum = -1;
      for (let s = 0; s + frameCount + win < frames.length; s += Math.max(1, Math.floor(win / 4))) {
        let sum = 0;
        for (let k = 0; k < frameCount; k++) sum += frames[s + k].energy;
        if (frameCount > 0 && sum / frameCount > bestSum) { bestSum = sum / frameCount; best = s; }
      }
      if (best > 0) startIdx = best;
    }
    // avoid the intro
    startIdx = Math.max(startIdx, frameIndexAt_(frames, 4));
  }
  if (!(startIdx >= 0)) startIdx = skipFrames || 0;
  if (startIdx >= frames.length) startIdx = 0;
  const endIdx = Math.min(frames.length - 1, startIdx + frameCount);
  const from = frames[startIdx].offset, to = frames[endIdx].offset + frames[endIdx].len;
  return { bytes: cutBytes_(bytes, from, to), seconds: Math.round((endIdx - startIdx) * frameSec), fromSec: Math.round(startIdx * frameSec) };
}
function stagingChatId_() {
  const explicit = String(cfg_("STAGING_CHAT_ID") || "").trim();
  if (explicit) return explicit;
  const ids = allAdminIds_();
  return ids.length ? ids[0] : "";
}
// Downloads the full audio of a track, cuts a demo, uploads it and stores file ids.
function autoCutDemo_(trackId, opts) {
  opts = opts || {};
  const t = trackById_(trackId);
  if (!t) return null;
  const full = mainFileOf_(t);
  if (!full) return null;
  const chat = String(opts.chatId || stagingChatId_());
  if (!chat) return null;
  const info = getFile_(full.file_id);
  if (!info || !info.file_path) return null;
  if (Number(info.file_size) > 18 * 1024 * 1024) {
    notifyUser_(chat, "ℹ️ حجم فایل «" + trunc_(t.title, 50) + "» برای ساخت دمو بیش از ۲۰ مگابایت است؛ دموی خودکار ساخته نشد.\nدمو را دستی بفرست.", null);
    return null;
  }
  const blob = downloadFileBlob_(info.file_path);
  if (!blob) return null;
  const cut = buildDemoCut_(blob.getBytes(), Number(t.duration) || Number(full.duration) || 0);
  if (!cut || !cut.bytes.length) return null;
  const uploaded = tgUpload_("sendAudio", {
    chat_id: chat,
    audio: Utilities.newBlob(cut.bytes, "audio/mpeg", "demo_" + t.track_id + ".mp3"),
    caption: "🎧 دموی خودکار «" + trunc_(t.title || "", 40) + "» · " + fa_(cut.seconds) + " ثانیه (از " + fa_(cut.fromSec) + "s)",
    title: "Demo — " + (t.title || ""),
    performer: t.artists || t.remixer_name || "",
    duration: String(cut.seconds)
  });
  if (!uploaded.ok || !uploaded.result || !uploaded.result.audio) return null;
  const a = uploaded.result.audio;
  putFile_(t.track_id, "demo", { tg_kind: "audio", file_id: a.file_id, file_unique_id: a.file_unique_id, file_name: "demo.mp3", mime_type: "audio/mpeg", file_size: a.file_size || cut.bytes.length, duration: cut.seconds });
  patch_(T.TRACKS, t.track_id, { demo_file_id: a.file_id });
  // keep the staging copy tidy
  if (uploaded.result.message_id && !opts.keepMessage) { /* the message doubles as staging storage */ }
  return { fileId: a.file_id, seconds: cut.seconds, fromSec: cut.fromSec };
}
// Called on submit/publish when a demo is missing.
function ensureDemo_(trackId) {
  const t = trackById_(trackId);
  if (!t || demoFileOf_(t)) return demoFileOf_(t);
  if (!cfgBool_("AUTO_CAPTURE_ENABLED")) return null;
  try { autoCutDemo_(trackId); } catch (e) { logError_("ensureDemo_", e); }
  return demoFileOf_(trackById_(trackId));
}
