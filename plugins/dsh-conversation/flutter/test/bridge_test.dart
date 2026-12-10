import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:openmuse_dsh_conversation_web/openmuse_dsh_conversation_web.dart';
void main() {
 test('bridge requires handshake, cannot send, and stops after account revocation',() async {
  final scripts=<String>[];var current=true,reads=0,older=0;
  final bridge=DshConversationBridge(projection:(_){reads++;return {'events':<Object?>[],'live':[],'optimistic':[],'cursor':1};},
   write:(s)async{scripts.add(s);},loadOlder:()async{older++;},fallback:(){},isCurrent:()=>current);
  await bridge.publish();expect(reads,0);
  await expectLater(bridge.receive(jsonEncode({'v':1,'method':'prompt'})),throwsFormatException);
  await expectLater(bridge.receive(jsonEncode({'v':1,'method':'loadOlder'})),throwsStateError);
  await bridge.receive(jsonEncode({'v':1,'method':'ready'}));expect(scripts,hasLength(1));
  await bridge.publish();expect(scripts.last.contains('"events"'),isFalse);
  await bridge.receive(jsonEncode({'v':1,'method':'loadOlder'}));expect(older,1);
  final count=scripts.length;current=false;await bridge.publish();await bridge.receive('{"v":1,"method":"loadOlder"}');
  expect(scripts.length,count);expect(older,1);bridge.close();
 });
 test('unsupported content falls back before it is exposed to the script',()async {
  var fallback=0,writes=0;
  final b=DshConversationBridge(projection:(_)=>{'unsupported':true,'events':[]},write:(_)async{writes++;},
   loadOlder:()async{},fallback:(){fallback++;},isCurrent:()=>true);
  await b.receive('{"v":1,"method":"ready"}');expect(fallback,1);expect(writes,0);b.close();
 });
  test('file navigation accepts only a link declared by this current journal', () async {
    final opened=<String>[];
    var current=true;
    final state=<String,Object?>{'events':[{'type':'assistant/message','seq':1,
      'data':{'message':{'content':[{'type':'text','text':'[Read](docs/qa.md)'}]}}}],
      'live':[],'optimistic':[],'cursor':1};
    final bridge=DshConversationBridge(projection:(_)=>state,write:(_)async{},loadOlder:()async{},
      fallback:(){},isCurrent:()=>current,openLink:(target)async{opened.add(target);});
    await bridge.receive('{"v":1,"method":"ready"}');
    await expectLater(bridge.receive('{"v":1,"method":"openLink","target":"../../private"}'),throwsFormatException);
    await expectLater(bridge.receive('{"v":1,"method":"openLink","target":"javascript:alert(1)"}'),throwsFormatException);
    await bridge.receive('{"v":1,"method":"openLink","target":"docs/qa.md"}');
    expect(opened,['docs/qa.md']);current=false;
    await bridge.receive('{"v":1,"method":"openLink","target":"docs/qa.md"}');expect(opened,hasLength(1));
    bridge.close();
  });

}
