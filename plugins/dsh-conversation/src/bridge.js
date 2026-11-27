// The host passes one authorized session's projection. This page cannot send,
// select a model, execute a tool or create an independent network subscription.
let durable = [], live = [], optimistic = [], running = false, cursor = -1;
let pendingQuestion = null;
const L = {running:'Running',done:'Done',toolFailed:'Failed',input:'Input',output:'Output'};
let scheduled = false;
function normalizedEvents(events) {
  return events.map(event => {
    const data = {...event.data};
    if (event.type === 'user/message') {
      const message = {...(data.message || data)};
      message.source ||= {kind:'user'};
      data.message = message;
    } else if (event.type === 'tool/result') {
      const message = data.message || data;
      const content = message.content || [];
      data.message = {content: content.some(b => b.type === 'tool-result') ? content :
        [{type:'tool-result',toolCallId:message.toolCallId,content,isError:message.isError === true}]};
    } else if (event.type === 'assistant/message' && !data.message) {
      data.message = {content:data.content || []};
    }
    return {...event, data};
  });
}
function renderProjection(value) {
  const messages = visibleMessages(normalizedEvents(value.events || []));
  for (const item of value.optimistic || []) messages.push({role:'user',blocks:[{kind:'text',text:item.text}]});
  for (const item of value.live || []) messages.push({role:'assistant',streaming:true,blocks:[
    ...(item.reasoning ? [{kind:'reasoning',text:item.reasoning}] : []),
    ...(item.text ? [{kind:'text',text:item.text}] : [])
  ]});
  return messages.map(renderMessage).join('');
}
function receive(value) {
  if (!value || value.v !== 1 || !Array.isArray(value.live) || !Array.isArray(value.optimistic)) return;
  if (Array.isArray(value.events)) {durable = value.events; cursor = value.cursor;}
  live = value.live; optimistic = value.optimistic; running = value.running === true;
  const zh = value.locale === 'zh';
  Object.assign(L, zh ? {running:'运行中',done:'完成',toolFailed:'失败',input:'输入',output:'输出'} :
    {running:'Running',done:'Done',toolFailed:'Failed',input:'Input',output:'Output'});
  document.documentElement.lang = zh ? 'zh-CN' : 'en';
  document.documentElement.dataset.openmuseTheme = value.theme;
  document.getElementById('older').hidden = !value.hasMore;
  document.getElementById('older').textContent = zh ? '加载更早消息' : 'Load earlier messages';
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    const box = document.getElementById('messages');
    const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
    const oldHeight = box.scrollHeight, oldTop = box.scrollTop;
    const state = [...box.querySelectorAll('details')].map((el, i) => [i, el.open]);
    box.innerHTML = renderProjection({events:durable,live,optimistic});
    for (const [index, open] of state) {const el=box.querySelectorAll('details')[index]; if(el) el.open=open;}
    document.getElementById('status').textContent = running ? L.running : '';
    if (nearBottom) box.scrollTop = box.scrollHeight;
    else box.scrollTop = oldTop + (value.prepended ? box.scrollHeight - oldHeight : 0);
  });
}
function host(method, target) {
  window.DshConversationHost?.postMessage(JSON.stringify({v:1,method,...(target ? {target} : {})}));
}
window.openMuseConversationReceive = receive;
document.getElementById('older').onclick = () => host('loadOlder');
document.addEventListener('click', event => {
  const link = event.target.closest('a');
  if (link) {event.preventDefault(); const target=link.dataset.resource;
    if(target) host('openLink',decodeURIComponent(target)); else host('fallback');}
});
host('ready');
