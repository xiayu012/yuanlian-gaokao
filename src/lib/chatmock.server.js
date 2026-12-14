// 只给预览部署做界面测试用：环境变量 CHAT_MOCK=1 且不是正式环境时，用写好的假回复代替 AI 网关，
// 但工具（算式核对、判答案）照样真跑，用来检查整条链路和手机上的显示。正式环境永远不会走这里。
export function mockGateway(body) {
  const msgs = body.messages || [];
  const tools = msgs.filter(m => m.role === 'tool');
  const user = [...msgs].reverse().find(m => m.role === 'user')?.content || '';
  const sys = msgs[0]?.content || '';
  const ans = /他填的是 ([^。\n]*)/.exec(sys)?.[1]?.trim();
  if (!tools.length) {
    const calls = [{ id: 'c1', type: 'function', function: { name: 'calc', arguments: JSON.stringify({ op: 'simplify', expr: '(x-1)*(x-3)-(x-2)^2' }) } }];
    if (ans) calls.push({ id: 'c2', type: 'function', function: { name: 'check_answer', arguments: JSON.stringify({ answer: ans }) } });
    return { choices: [{ message: { role: 'assistant', content: '', tool_calls: calls } }], usage: { prompt_tokens: 10, completion_tokens: 10 } };
  }
  const res = tools.map(t => t.content).join('；');
  const text = /完整|讲一遍/.test(user)
    ? `（模拟回复）完整过程：\n\n1. 作差：$(x-1)(x-3)-(x-2)^2$\n2. 展开：$x^2-4x+3-(x^2-4x+4)=-1$\n3. 所以差恒为 $-1<0$，选 **A**。\n\n$$ (x-1)(x-3) < (x-2)^2 $$\n\n代码核对结果：${res}`
    : `（模拟回复）**提示**：比大小先想到*作差*，把 $(x-1)(x-3)-(x-2)^2$ 展开看看是不是常数。\n\n代码核对结果：${res}\n\n<script>alert(1)</script> [链接](https://example.com)`;
  return { choices: [{ message: { role: 'assistant', content: text } }], usage: { prompt_tokens: 10, completion_tokens: 10 } };
}
