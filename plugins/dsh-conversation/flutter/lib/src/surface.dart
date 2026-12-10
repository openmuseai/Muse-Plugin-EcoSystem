import 'dart:async';
import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'bridge.dart';
import 'renderer.dart';

final class DshConversationWebSurface extends StatefulWidget {
  const DshConversationWebSurface({
    super.key,
    required this.renderer,
    required this.projection,
    required this.changes,
    required this.loadOlder,
    required this.onFallback,
    required this.isCurrent,
    this.openLink,
    this.onControllerReady,
  });
  final DshWebRenderer renderer;
  final Map<String, Object?> Function(bool includeJournal) projection;
  final Stream<void> changes;
  final Future<void> Function() loadOlder;
  final VoidCallback onFallback;
  final Future<void> Function(String target)? openLink;
  final ValueChanged<WebViewController>? onControllerReady;
  final bool Function() isCurrent;
  @override
  State<DshConversationWebSurface> createState() => _SurfaceState();
}

final class _SurfaceState extends State<DshConversationWebSurface> {
  WebViewController? _web;
  DshConversationBridge? _bridge;
  StreamSubscription<void>? _changes;
  Timer? _update, _readyTimeout;
  bool _failed = false;
  @override
  void initState() {
    super.initState();
    unawaited(_start());
  }

  void _fallback() {
    if (!mounted || _failed) return;
    _failed = true;
    _bridge?.close();
    _update?.cancel();
    _readyTimeout?.cancel();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) widget.onFallback();
    });
  }

  Future<void> _start() async {
    try {
      final web = WebViewController();
      final bridge = DshConversationBridge(
        projection: widget.projection,
        openLink: widget.openLink,
        write: web.runJavaScript,
        loadOlder: widget.loadOlder,
        fallback: _fallback,
        isCurrent: () => mounted && !_failed && widget.isCurrent(),
      );
      _bridge = bridge;
      await web.setJavaScriptMode(JavaScriptMode.unrestricted);
      await web.setNavigationDelegate(
        NavigationDelegate(
          onNavigationRequest: (r) => r.url == 'about:blank'
              ? NavigationDecision.navigate
              : NavigationDecision.prevent,
          onWebResourceError: (e) {
            if (e.isForMainFrame != false) _fallback();
          },
        ),
      );
      await web.addJavaScriptChannel(
        'DshConversationHost',
        onMessageReceived: (m) {
          unawaited(
            bridge
                .receive(m.message)
                .then<void>((_) {
                  if (bridge.ready) _readyTimeout?.cancel();
                })
                .catchError((Object _) => _fallback()),
          );
        },
      );
      const csp =
          "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; "
          "img-src data:; font-src data:; connect-src 'none'; frame-src 'none'; "
          "object-src 'none'; form-action 'none'; base-uri 'none'";
      final document = widget.renderer.html.replaceFirst(
        '<head>',
        '<head><meta http-equiv="Content-Security-Policy" content="$csp">',
      );
      if (!mounted || _failed) return;
      _web = web;
      widget.onControllerReady?.call(web);
      _changes = widget.changes.listen((_) {
        _update ??= Timer(const Duration(milliseconds: 32), () {
          _update = null;
          unawaited(bridge.publish().catchError((Object _) => _fallback()));
        });
      });
      _readyTimeout = Timer(const Duration(seconds: 8), _fallback);
      await web.loadHtmlString(document);
      if (mounted) setState(() {});
    } on Object {
      _fallback();
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    unawaited(
      _bridge?.publish().catchError((Object _) => _fallback()) ??
          Future<void>.value(),
    );
  }

  @override
  void didUpdateWidget(covariant DshConversationWebSurface oldWidget) {
    super.didUpdateWidget(oldWidget);
    unawaited(
      _bridge?.publish().catchError((Object _) => _fallback()) ??
          Future<void>.value(),
    );
  }

  @override
  void dispose() {
    _bridge?.close();
    _update?.cancel();
    _readyTimeout?.cancel();
    unawaited(_changes?.cancel());
    // Remove the privileged channel before releasing the platform view.
    unawaited(
      _web
              ?.removeJavaScriptChannel('DshConversationHost')
              .catchError((Object _) {}) ??
          Future<void>.value(),
    );
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => _web == null
      ? const Center(child: CircularProgressIndicator.adaptive())
      : WebViewWidget(controller: _web!);
}
