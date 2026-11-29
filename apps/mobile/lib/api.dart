// The Kaabil backend (apps/api), from the app. dart:io only, no extra package.
// Two links, as in the web app: the person's phone (paired with the family's one-time code, then a
// device token) and a signed-in family member (Better Auth's session cookie). The endpoints and
// shapes are the ones in packages/contract/src/routes.ts.
import 'dart:async';
import 'dart:convert';
import 'dart:io';

class ApiError implements Exception {
  ApiError(this.status, this.message);
  final int status;
  final String message;
  @override
  String toString() => status == 0 ? message : '$message ($status)';
}

class Api {
  Api(String base) : base = base.trim().replaceAll(RegExp(r'/+$'), '');
  final String base;
  String? deviceToken;

  /// The family session: Better Auth's cookies, kept from Set-Cookie and sent back.
  final _cookies = <String, String>{};
  bool get signedIn => _cookies.isNotEmpty;
  final _http = HttpClient()..connectionTimeout = const Duration(seconds: 8);

  Future<dynamic> send(String method, String path, {Object? body, bool device = false, Duration timeout = const Duration(seconds: 15)}) async {
    try {
      final req = await _http.openUrl(method, Uri.parse('$base$path'));
      if (device) req.headers.set(HttpHeaders.authorizationHeader, 'Bearer $deviceToken');
      if (!device && _cookies.isNotEmpty) req.headers.set(HttpHeaders.cookieHeader, _cookies.entries.map((e) => '${e.key}=${e.value}').join('; '));
      if (body != null) {
        req.headers.contentType = ContentType.json;
        req.write(jsonEncode(body));
      }
      final res = await req.close().timeout(timeout);
      for (final c in res.cookies) {
        c.value.isEmpty ? _cookies.remove(c.name) : _cookies[c.name] = c.value;
      }
      final text = await res.transform(utf8.decoder).join();
      final json = text.isEmpty ? null : jsonDecode(text);
      if (res.statusCode >= 400) {
        final msg = json is Map && json['error'] is Map ? json['error']['message'] : (json is Map ? json['message'] : null);
        throw ApiError(res.statusCode, '${msg ?? 'Request failed'}');
      }
      return json;
    } on ApiError {
      rethrow;
    } on TimeoutException {
      throw ApiError(0, 'The server did not answer in time.');
    } on Exception {
      throw ApiError(0, 'Cannot reach $base. Is the server running, and is the phone on the same network?');
    }
  }

  void close() => _http.close(force: true);

  // ---- the person's phone
  Future<String> pair(String code, String deviceName) async {
    final r = await send('POST', '/api/device/pair', body: {'code': code.replaceAll(RegExp(r'\D'), ''), 'deviceName': deviceName});
    deviceToken = r['deviceToken'] as String;
    return r['groupId'] as String;
  }

  Future<Map<String, dynamic>> plan() async => (await send('GET', '/api/device/plan', device: true)) as Map<String, dynamic>;
  Future<void> postDose(Map<String, Object> dose) => send('POST', '/api/device/doses', body: dose, device: true);
  Future<void> postAlert(Map<String, Object> alert) => send('POST', '/api/device/alerts', body: alert, device: true);

  // ---- the family
  Future<void> signIn(String email, String password) => send('POST', '/api/auth/sign-in/email', body: {'email': email.trim(), 'password': password});
  Future<void> signOut() async {
    await send('POST', '/api/auth/sign-out', body: {});
    _cookies.clear();
  }

  Future<Map<String, dynamic>> me() async => (await send('GET', '/api/care/me')) as Map<String, dynamic>;
  Future<Map<String, dynamic>> group(String id) async => (await send('GET', '/api/care/groups/$id')) as Map<String, dynamic>;
  Future<List<dynamic>> doses(String id) async => (await send('GET', '/api/care/groups/$id/doses'))['doses'] as List<dynamic>;
  Future<List<dynamic>> alerts(String id) async => (await send('GET', '/api/care/groups/$id/alerts'))['alerts'] as List<dynamic>;
  Future<void> acknowledge(String id, String alertId) => send('POST', '/api/care/groups/$id/alerts/$alertId/ack');
  Future<String> pairingCode(String id) async => (await send('POST', '/api/care/groups/$id/pairing-codes'))['code'] as String;

  /// Long polling (the same events as the stream): returns the events and the id to ask after next.
  /// The first call, with no [after], only learns where the log is.
  Future<(List<Map<String, dynamic>>, int)> poll(String path, int? after, {bool device = false}) async {
    final r = await send('GET', after == null ? path : '$path?after=$after&wait=25000', device: device, timeout: const Duration(seconds: 40));
    final events = [for (final e in r['events'] as List) (e['event'] as Map<String, dynamic>)];
    return (events, r['last'] as int);
  }
}
