import 'dart:convert';
import 'package:flutter/services.dart';
import 'package:openmuse_mobile_plugin_runtime/openmuse_mobile_plugin_runtime.dart';

/// One pinned set of bytes per mounted conversation, including during updates.
final class DshWebRenderer {
  DshWebRenderer(MobilePluginBundle bundle)
    : html = bundle.html!,
      version = bundle.version {
    if (!accepts(bundle))
      throw const FormatException('Incompatible conversation renderer');
  }
  static const id = 'com.openmuse.dsh-conversation';
  static const abi = 'openmuse.dsh-conversation/1';
  final String html, version;
  static bool accepts(MobilePluginBundle bundle) =>
      bundle.id == id &&
      bundle.isWebView &&
      bundle.manifest.artifacts.every((a) => a.abi == abi);

  static Future<DshWebRenderer?> select(MobilePluginStore? store) async {
    if (store?.isInstalled(id) == true) {
      if (!store!.isEnabled(id)) return null;
      final bundle = store.installed(id)!;
      return accepts(bundle) ? DshWebRenderer(bundle) : null;
    }
    final source = await rootBundle.loadString(
      'packages/openmuse_dsh_conversation_web/assets/conversation.json',
    );
    return DshWebRenderer(
      MobilePluginBundle.fromJson(
        Map<String, Object?>.from(jsonDecode(source) as Map),
      ),
    );
  }
}
