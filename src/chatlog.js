/* Genie: a readable log of the open chat (text only), to send to whoever helps with the app. No DOM. Needs core.js (Core).
   Never in it: keys, tokens, addresses, memories, cards, her private thoughts, pictures. */
const ChatLog = (function () {
  const _C = typeof Core !== 'undefined' ? Core : require('./core.js');
  const two = n => String(n).padStart(2, '0');
  const at = t => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`; };
  // o: { msgs, st, title, spend, nameOf(m), last } ; last = how many messages, 0 = all
  function text(o) {
    const all = (o.msgs || []).filter(m => !m.pending), list = o.last ? all.slice(-o.last) : all, st = o.st || {};
    const model = st.provider === 'openrouter' ? st.model : st.provider === 'local' ? (st.localModel || 'auto') : '';
    const head = [`Genie ${_C.BUILD} · ${o.title || ''}`,
      `AI: ${st.provider || ''}${model ? ' · ' + model : ''}${st.adult && st.sceneModel && st.provider === 'openrouter' ? ' · 18+ scenes: ' + st.sceneModel : ''}`,
      `Mode: ${st.mode} · length: ${st.length || 'auto'} · 18+: ${st.adult ? 'on' : 'off'} · language: ${st.replyLang || 'auto'}${o.spend ? ' · room: ' + o.spend : ''}`,
      `Messages: ${list.length} of ${all.length} · saved ${at(o.now || Date.now())}`];
    const body = list.map(m => {
      const n = (m.versions || []).length, pic = m.img || m.pic || m.photo ? ' [picture]' : '';
      return `[${m.t ? at(m.t) : '?'}] ${o.nameOf(m)}${n > 1 ? ` (version ${m.v + 1} of ${n})` : ''}:${pic}\n${_C.textOf(m).trim()}`;
    });
    return head.join('\n') + '\n\n' + body.join('\n\n') + '\n';
  }
  const fileName = (title, now) => `genie-log-${(String(title || 'chat').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'chat').slice(0, 40)}-${at(now || Date.now()).replace(/[ :]/g, '-')}.txt`;
  return { text, fileName };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = ChatLog;
