import 'dart:convert';

/// Read-only projection bridge. AI sends remain behind the native composer and
/// its recipient/consent checks; no credentials or generic RPC enter JavaScript.
final class DshConversationBridge {
  DshConversationBridge({
    required this.projection,
    required this.write,
    required this.loadOlder,
    required this.fallback,
    required this.isCurrent,
    this.openLink,
  });
  final Map<String, Object?> Function(bool includeJournal) projection;
  final Future<void> Function(String script) write;
  final Future<void> Function() loadOlder;
  final void Function() fallback;
  final bool Function() isCurrent;
  final Future<void> Function(String target)? openLink;
  bool _closed = false, _ready = false, _writing = false, _dirty = false;
  Object? _window;
  bool get ready => _ready;

  Future<void> receive(String raw) async {
    if (_closed || !isCurrent()) return;
    if (raw.length > 16 * 1024)
      throw const FormatException('Bridge budget exceeded');
    final value = jsonDecode(raw);
    if (value is! Map ||
        value['v'] != 1 ||
        value.keys.any(
          (k) => !{
            'v',
            'method',
            if (value['method'] == 'openLink') 'target',
          }.contains(k),
        )) {
      throw const FormatException('Invalid conversation bridge request');
    }
    switch (value['method']) {
      case 'ready':
        _ready = true;
        _window = null;
        await publish();
      case 'loadOlder':
        if (!_ready) throw StateError('Renderer is not ready');
        await loadOlder();
        if (!_closed && isCurrent()) {
          _window = null;
          await publish();
        }
      case 'openLink':
        final target = value['target'];
        if (!_ready ||
            target is! String ||
            target.isEmpty ||
            target.length > 8192 ||
            !allowsLink(projection(true), target)) {
          throw const FormatException(
            'Link is not in the current conversation',
          );
        }
        final open = openLink;
        if (open == null) {
          fallback();
          return;
        }
        await open(target);
      case 'fallback':
        if (_ready) fallback();
      default:
        throw const FormatException('Conversation operation unavailable');
    }
  }

  Future<void> publish() async {
    if (_closed || !_ready || !isCurrent()) return;
    _dirty = true;
    if (_writing) return;
    _writing = true;
    try {
      while (_dirty && !_closed && isCurrent()) {
        _dirty = false;
        final state = projection(true);
        if (state['unsupported'] == true) {
          fallback();
          return;
        }
        final events = state['events'] as List;
        final window = '${state['cursor']}:${jsonEncode(events).hashCode}';
        final message = {...state, 'v': 1};
        if (_window == window) message.remove('events');
        final encoded = jsonEncode(message);
        if (encoded.length > 512 * 1024) {
          fallback();
          return;
        }
        // JSON remains a string argument. Payloads never become executable code.
        await write(
          'window.openMuseConversationReceive(JSON.parse(${jsonEncode(encoded)}))',
        );
        if (!_closed && isCurrent()) _window = window;
      }
    } finally {
      _writing = false;
    }
  }

  static bool allowsLink(Map<String, Object?> state, String target) {
    final uri = Uri.tryParse(target);
    if (uri == null ||
        (uri.hasScheme &&
            !{'http', 'https', 'file', 'dsh-resource'}.contains(uri.scheme)))
      return false;
    final events = state['events'];
    if (events is! List) return false;
    for (final raw in events.whereType<Map>()) {
      if (!{'assistant/message', 'user/message'}.contains(raw['type']))
        continue;
      final data = raw['data'];
      if (data is! Map) continue;
      final message = data['message'] is Map ? data['message'] as Map : data;
      final blocks = message['content'];
      if (blocks is! List) continue;
      for (final block in blocks.whereType<Map>()) {
        if (block['type'] != 'text' || block['text'] is! String) continue;
        for (final match in RegExp(
          r'\[[^\]]+\]\(([^ )]+)\)',
        ).allMatches(block['text'] as String)) {
          if (match.group(1) == target) return true;
        }
      }
    }
    return false;
  }

  void close() {
    _closed = true;
    _ready = false;
    _dirty = false;
  }
}
