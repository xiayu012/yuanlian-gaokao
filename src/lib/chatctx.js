// 聊天机器人要知道“学生现在在看什么”：各页面把当前内容登记在这里（只在本页内存里，不上传，问的时候才随问题一起发）。
// 分层：lesson（这一课）< q（这一道题）；后登记的盖住先登记的。
const layers = {};
export function setChatCtx(name, data) {
  if (data) layers[name] = data; else delete layers[name];
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('ylgk-chatctx'));
}
export function getChatCtx() {
  const c = { ...(layers.lesson || {}), ...(layers.q || {}) };
  if (!layers.q) { delete c.item; delete c.answered; }
  return c;
}
