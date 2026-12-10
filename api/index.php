<?php
// Mat Mohol BD — Hostinger PHP 8.x REST API powered by Supabase PostgreSQL & Storage
// Zero external dependencies; 100% API-compatible with Vercel Node.js backend (api/index.js)

declare(strict_types=1);

// Load private Hostinger credentials (api/.env.php is git-ignored & blocked by .htaccess)
$localEnv = __DIR__ . '/.env.php';
if (is_file($localEnv)) {
    $cfg = include $localEnv;
    if (is_array($cfg)) {
        foreach ($cfg as $k => $v) {
            if (!getenv($k) && is_string($v)) {
                putenv($k . '=' . $v);
                $_ENV[$k] = $v;
            }
        }
    }
}

$SUPABASE_URL = rtrim(trim(preg_replace('/^\xEF\xBB\xBF/', '', (string)(getenv('SUPABASE_URL') ?: ''))), '/');
$SERVICE_KEY  = trim(preg_replace('/^\xEF\xBB\xBF/', '', (string)(getenv('SUPABASE_SERVICE_ROLE_KEY') ?: '')));

$STATIC_CATALOG_MEDIA = [
    'carpet-navy-room.jpg', 'carpet-navy-flat.jpg', 'carpet-navy-backing.jpg',
    'carpet-cobalt-room.jpg', 'carpet-cobalt-size.jpg', 'carpet-cobalt-backing.jpg',
    'carpet-black-room.jpg', 'carpet-black-size.jpg', 'carpet-black-backing.jpg',
    'carpet-turquoise-room.jpg', 'carpet-turquoise-size.jpg', 'carpet-turquoise-backing.jpg',
    'carpet-maroon-room.jpg', 'carpet-maroon-size.jpg', 'carpet-maroon-backing.jpg',
    'doormat-charcoal-rose.jpg',
    'clean-premium-carpet-crimson.jpg', 'clean-premium-carpet-royal-gold.jpg', 'clean-premium-carpet-beige-foldable.jpg',
    'clean-premium-carpet-emerald.jpg', 'clean-floral-doormat-royal.jpg', 'clean-floral-doormat-rose.jpg',
    'clean-prayer-mat-emerald.jpg', 'clean-prayer-mat-crescent.jpg', 'clean-prayer-mat-ivory.jpg',
    'clean-kitchen-mat-2pc.jpg', 'clean-kitchen-mat-modern.jpg', 'clean-dining-runner-red.jpg',
    'clean-dining-runner-striped.jpg', 'clean-welcome-mat-tulip.jpg', 'clean-welcome-mat-solid.jpg',
    'clean-welcome-mat-velvet.jpg', 'lifestyle-carpet-blue.jpg', 'clean-bedside-runner.jpg',
    'round-table-mat-floral.jpg', 'clean-round-table-mat-woven.jpg'
];

/* ---------------- Helpers ---------------- */
function send_json($data, int $status = 200): void {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function read_json_body(): array {
    $raw = file_get_contents('php://input');
    if (!$raw) return [];
    $dec = json_decode($raw, true);
    return is_array($dec) ? $dec : [];
}

function get_auth_header(): string {
    if (!empty($_SERVER['HTTP_AUTHORIZATION'])) return trim((string)$_SERVER['HTTP_AUTHORIZATION']);
    if (!empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) return trim((string)$_SERVER['REDIRECT_HTTP_AUTHORIZATION']);
    if (function_exists('getallheaders')) {
        foreach (getallheaders() as $k => $v) {
            if (strtolower((string)$k) === 'authorization') return trim((string)$v);
        }
    }
    return '';
}

function hash_password_mm(string $password, ?string $salt = null): string {
    $salt = $salt ?? bin2hex(random_bytes(16));
    $dk = hash_pbkdf2('sha256', $password, $salt, 120000, 64, false);
    return $salt . '$' . $dk;
}

function verify_password_mm(string $password, string $stored): bool {
    if (!$stored || strpos($stored, '$') === false) return false;
    [$salt, $expected] = explode('$', $stored, 2);
    $actual = explode('$', hash_password_mm($password, $salt), 2)[1];
    return hash_equals($expected, $actual);
}

function sb(string $path, string $method = 'GET', $body = null, string $prefer = '') {
    global $SUPABASE_URL, $SERVICE_KEY;
    if (!$SUPABASE_URL || !$SERVICE_KEY) {
        throw new RuntimeException('Supabase credentials are not configured in api/.env.php.');
    }
    $ch = curl_init($SUPABASE_URL . '/rest/v1/' . $path);
    $headers = [
        'apikey: ' . $SERVICE_KEY,
        'Authorization: Bearer ' . $SERVICE_KEY,
        'Content-Type: application/json'
    ];
    if ($prefer !== '') $headers[] = 'Prefer: ' . $prefer;
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_TIMEOUT => 20,
    ]);
    if ($body !== null) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    }
    $resp = curl_exec($ch);
    $err = curl_error($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($resp === false) throw new RuntimeException('Supabase request failed: ' . $err);
    $json = $resp !== '' ? json_decode($resp, true) : null;
    if ($code < 200 || $code >= 300) {
        $msg = is_array($json) ? ($json['message'] ?? $json['error'] ?? $json['details'] ?? "Supabase error ($code)") : "Supabase error ($code)";
        throw new RuntimeException((string)$msg);
    }
    return $json;
}

function map_product(array $r): array {
    return [
        'id' => $r['id'],
        'name' => $r['name'],
        'shortName' => $r['short_name'],
        'badge' => $r['badge'] ?? null,
        'tabs' => is_array($r['tabs_json'] ?? null) ? $r['tabs_json'] : [],
        'category' => $r['category'],
        'style' => $r['style'] ?? 'Traditional',
        'color' => $r['color'] ?? 'Multi',
        'room' => $r['room'] ?? 'Living Room',
        'washable' => (bool)($r['washable'] ?? true),
        'rating' => (float)($r['rating'] ?? 4.9),
        'reviews' => (int)($r['reviews'] ?? 0),
        'minPrice' => (float)($r['min_price'] ?? 0),
        'maxPrice' => (float)($r['max_price'] ?? 0),
        'compareAt' => !empty($r['compare_at']) ? (float)$r['compare_at'] : null,
        'discountLabel' => $r['discount_label'] ?? null,
        'thickness' => $r['thickness'] ?? '10mm',
        'weight' => $r['weight'] ?? '1,500 gsm',
        'material' => $r['material'] ?? '',
        'origin' => $r['origin'] ?? 'Mat Mohol BD',
        'imageUrl' => $r['image_url'] ?? '',
        'roomImageUrl' => $r['room_image_url'] ?: ($r['image_url'] ?? ''),
        'sizes' => is_array($r['sizes_json'] ?? null) ? $r['sizes_json'] : [],
        'stock' => (int)($r['stock'] ?? 0),
        'status' => $r['status'] ?? 'published',
        'createdAt' => substr(str_replace('T', ' ', (string)($r['created_at'] ?? '')), 0, 19),
        'updatedAt' => substr(str_replace('T', ' ', (string)($r['updated_at'] ?? '')), 0, 19),
    ];
}

function map_order(array $r): array {
    return [
        'id' => $r['id'],
        'orderRef' => $r['order_ref'],
        'customerName' => $r['customer_name'],
        'phone' => $r['phone'],
        'email' => $r['email'] ?? '',
        'address' => $r['address'],
        'district' => $r['district'],
        'items' => is_array($r['items_json'] ?? null) ? $r['items_json'] : [],
        'subtotal' => (float)($r['subtotal'] ?? 0),
        'discount' => (float)($r['discount'] ?? 0),
        'promoCode' => $r['promo_code'] ?? '',
        'deliveryFee' => (float)($r['delivery_fee'] ?? 0),
        'total' => (float)($r['total'] ?? 0),
        'paymentMethod' => $r['payment_method'],
        'paymentStatus' => $r['payment_status'],
        'transactionId' => $r['transaction_id'] ?? '',
        'orderStatus' => $r['order_status'],
        'notes' => $r['notes'] ?? '',
        'createdAt' => substr(str_replace('T', ' ', (string)($r['created_at'] ?? '')), 0, 19),
        'updatedAt' => substr(str_replace('T', ' ', (string)($r['updated_at'] ?? '')), 0, 19),
    ];
}

function map_gateway(array $r, bool $includeSecrets = false): array {
    $cfg = is_array($r['config_json'] ?? null) ? $r['config_json'] : [];
    if (!$includeSecrets) {
        $pub = [];
        foreach (['merchant_number', 'merchant_note', 'dhaka_fee', 'outside_dhaka_fee', 'advance_outside_dhaka', 'publishable_key'] as $k) {
            if (array_key_exists($k, $cfg)) $pub[$k] = $cfg[$k];
        }
        $cfg = $pub;
    }
    return [
        'id' => $r['id'],
        'name' => $r['name'],
        'badge' => $r['badge'],
        'color' => $r['color'],
        'enabled' => (bool)($r['enabled'] ?? false),
        'mode' => $r['mode'] ?? 'sandbox',
        'description' => $r['description'] ?? '',
        'config' => $cfg,
        'updatedAt' => substr(str_replace('T', ' ', (string)($r['updated_at'] ?? '')), 0, 19),
    ];
}

function get_settings_obj(): array {
    $rows = sb('mm_settings?select=key,value') ?: [];
    $out = [];
    foreach ($rows as $r) $out[$r['key']] = $r['value'];
    return $out;
}

function get_json_setting(string $key): array {
    try {
        $rows = sb('mm_settings?key=eq.' . rawurlencode($key) . '&limit=1') ?: [];
        if (!empty($rows[0]['value'])) {
            $dec = json_decode((string)$rows[0]['value'], true);
            if (is_array($dec)) return $dec;
        }
    } catch (Throwable $e) {}
    return [];
}

function set_json_setting(string $key, array $obj): void {
    sb('mm_settings', 'POST', [['key' => $key, 'value' => json_encode($obj, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)]], 'resolution=merge-duplicates');
}

const DEFAULT_PRODUCT_MEDIA = [
    'mm-01' => [
        'videoUrl' => 'assets/videos/carpet-maroon-demo.mp4',
        'gallery' => [
            ['label' => 'Living Room View', 'src' => 'assets/products/carpet-maroon-room.jpg'],
            ['label' => 'Size Chart (80×140cm)', 'src' => 'assets/products/carpet-maroon-size.jpg'],
            ['label' => 'Anti-Slip Dot Backing', 'src' => 'assets/products/carpet-maroon-backing.jpg'],
        ],
    ],
    'mm-21' => [
        'videoUrl' => 'assets/videos/carpet-navy-demo.mp4',
        'gallery' => [
            ['label' => 'Living Room View', 'src' => 'assets/products/carpet-navy-room.jpg'],
            ['label' => 'Full Top View', 'src' => 'assets/products/carpet-navy-flat.jpg'],
            ['label' => 'Anti-Slip Dot Backing', 'src' => 'assets/products/carpet-navy-backing.jpg'],
        ],
    ],
    'mm-14' => [
        'videoUrl' => 'assets/videos/carpet-cobalt-demo.mp4',
        'gallery' => [
            ['label' => 'Living Room View', 'src' => 'assets/products/carpet-cobalt-room.jpg'],
            ['label' => 'Size Chart (80×140cm)', 'src' => 'assets/products/carpet-cobalt-size.jpg'],
            ['label' => 'Anti-Slip Dot Backing', 'src' => 'assets/products/carpet-cobalt-backing.jpg'],
        ],
    ],
    'mm-22' => [
        'videoUrl' => 'assets/videos/carpet-black-demo.mp4',
        'gallery' => [
            ['label' => 'Living Room View', 'src' => 'assets/products/carpet-black-room.jpg'],
            ['label' => 'Size Chart (80×140cm)', 'src' => 'assets/products/carpet-black-size.jpg'],
            ['label' => 'Anti-Slip Dot Backing', 'src' => 'assets/products/carpet-black-backing.jpg'],
        ],
    ],
    'mm-23' => [
        'videoUrl' => 'assets/videos/carpet-turquoise-demo.mp4',
        'gallery' => [
            ['label' => 'Living Room View', 'src' => 'assets/products/carpet-turquoise-room.jpg'],
            ['label' => 'Size Chart (80×140cm)', 'src' => 'assets/products/carpet-turquoise-size.jpg'],
            ['label' => 'Anti-Slip Dot Backing', 'src' => 'assets/products/carpet-turquoise-backing.jpg'],
        ],
    ],
    'mm-24' => [
        'videoUrl' => '',
        'gallery' => [
            ['label' => 'Studio Top View', 'src' => 'assets/products/doormat-charcoal-rose.jpg'],
            ['label' => 'Entryway Styling', 'src' => 'assets/products/clean-floral-doormat-royal.jpg'],
        ],
    ],
];

function attach_media(array $prod, array $mediaMap): array {
    $m = $mediaMap[$prod['id']] ?? (DEFAULT_PRODUCT_MEDIA[$prod['id']] ?? null);
    if (is_array($m)) {
        if (!empty($m['gallery']) && is_array($m['gallery'])) $prod['gallery'] = $m['gallery'];
        if (array_key_exists('videoUrl', $m)) $prod['videoUrl'] = (string)$m['videoUrl'];
    }
    return $prod;
}

function next_order_ref(): string {
    $settings = get_settings_obj();
    $counter = (int)($settings['order_seq_counter'] ?? 0);
    $rows = sb('mm_orders?select=order_ref') ?: [];
    $maxNum = $counter;
    foreach ($rows as $r) {
        $ref = (string)($r['order_ref'] ?? '');
        if (preg_match('/^MM-(\d+)$/', $ref, $m)) {
            $n = (int)$m[1];
            if ($n > $maxNum && $n < 999999) $maxNum = $n;
        }
    }
    $next = $maxNum + 1;
    sb('mm_settings', 'POST', [['key' => 'order_seq_counter', 'value' => (string)$next]], 'resolution=merge-duplicates');
    return 'MM-' . str_pad((string)$next, 4, '0', STR_PAD_LEFT);
}

function next_manual_invoice_no(array $manualList, bool $increment = false): string {
    $settings = get_settings_obj();
    $counter = (int)($settings['manual_invoice_seq_counter'] ?? 0);
    $maxNum = $counter;
    foreach ($manualList as $inv) {
        $no = (string)($inv['invoiceNo'] ?? '');
        if (preg_match('/^INV-M-(\d+)$/', $no, $m)) {
            $n = (int)$m[1];
            if ($n > $maxNum) $maxNum = $n;
        }
    }
    $next = $maxNum + 1;
    if ($increment) {
        sb('mm_settings', 'POST', [['key' => 'manual_invoice_seq_counter', 'value' => (string)$next]], 'resolution=merge-duplicates');
    }
    return 'INV-M-' . str_pad((string)$next, 4, '0', STR_PAD_LEFT);
}

function format_auto_invoice_no(string $orderRef): string {
    if (preg_match('/^MM-(\d+)$/', $orderRef, $m)) {
        return 'INV-' . str_pad($m[1], 4, '0', STR_PAD_LEFT);
    }
    return 'INV-' . $orderRef;
}

function default_courier_config(): array {
    return [
        'autoSendEnabled' => true,
        'autoTrigger' => 'on_checkout',
        'defaultProvider' => 'steadfast',
        'providers' => [
            'steadfast' => [
                'name' => 'Steadfast Courier',
                'enabled' => true,
                'mode' => 'sandbox',
                'baseUrl' => 'https://portal.packzy.com/api/v1',
                'apiKey' => '',
                'secretKey' => ''
            ],
            'pathao' => [
                'name' => 'Pathao Courier',
                'enabled' => false,
                'mode' => 'sandbox',
                'liveBaseUrl' => 'https://api-hermes.pathao.com',
                'sandboxBaseUrl' => 'https://courier-api-sandbox.pathao.com',
                'clientId' => '',
                'clientSecret' => '',
                'username' => '',
                'password' => '',
                'storeId' => ''
            ],
            'redx' => [
                'name' => 'RedX Logistics',
                'enabled' => false,
                'mode' => 'sandbox',
                'liveBaseUrl' => 'https://openapi.redx.com.bd/v1.0.0-beta',
                'sandboxBaseUrl' => 'https://sandbox.redx.com.bd/v1.0.0-beta',
                'accessToken' => '',
                'pickupStoreId' => '',
                'defaultAreaId' => '1'
            ],
            'webhook' => [
                'name' => 'Custom Courier / Webhook',
                'enabled' => false,
                'mode' => 'live',
                'webhookUrl' => '',
                'authHeader' => ''
            ]
        ]
    ];
}

function merge_courier_config(array $saved): array {
    $def = default_courier_config();
    $providers = [];
    foreach ($def['providers'] as $k => $dv) {
        $sv = (isset($saved['providers'][$k]) && is_array($saved['providers'][$k])) ? $saved['providers'][$k] : [];
        $providers[$k] = array_merge($dv, $sv);
    }
    return [
        'autoSendEnabled' => array_key_exists('autoSendEnabled', $saved) ? (bool)$saved['autoSendEnabled'] : $def['autoSendEnabled'],
        'autoTrigger' => (string)($saved['autoTrigger'] ?? $def['autoTrigger']),
        'defaultProvider' => (string)($saved['defaultProvider'] ?? $def['defaultProvider']),
        'providers' => $providers
    ];
}

function get_courier_config(): array {
    return merge_courier_config(get_json_setting('courier_integrations_config'));
}

function attach_courier(array $order, array $courierMap): array {
    $c = $courierMap[$order['orderRef']] ?? null;
    $is = is_array($c);
    $order['courierProvider'] = $is ? (string)($c['courierProvider'] ?? '') : '';
    $order['courierName'] = $is ? (string)($c['courierName'] ?? '') : '';
    $order['consignmentId'] = $is ? (string)($c['consignmentId'] ?? '') : '';
    $order['trackingCode'] = $is ? (string)($c['trackingCode'] ?? '') : '';
    $order['courierNote'] = $is ? (string)($c['courierNote'] ?? '') : '';
    $order['trackingUrl'] = $is ? (string)($c['trackingUrl'] ?? '') : '';
    $order['courierStatus'] = $is ? (string)($c['courierStatus'] ?? '') : '';
    $order['dispatchState'] = $is ? (string)($c['dispatchState'] ?? '') : '';
    $order['autoDispatched'] = $is ? (bool)($c['autoDispatched'] ?? false) : false;
    $order['dispatchedAt'] = $is ? (string)($c['dispatchedAt'] ?? '') : '';
    $order['lastSyncedAt'] = $is ? (string)($c['lastSyncedAt'] ?? '') : '';
    $order['dispatchError'] = $is ? (string)($c['dispatchError'] ?? '') : '';
    return $order;
}

function normalize_bd_phone(string $phone): string {
    $d = preg_replace('/[^0-9]/', '', $phone);
    if (strpos($d, '880') === 0 && strlen($d) >= 13) $d = '0' . substr($d, 3);
    if (strlen($d) === 10 && strpos($d, '1') === 0) $d = '0' . $d;
    return $d !== '' ? substr($d, 0, 11) : $phone;
}

function build_tracking_url(string $providerId, string $code): string {
    if ($code === '') return '';
    if ($providerId === 'steadfast') return 'https://steadfast.com.bd/t/' . rawurlencode($code);
    if ($providerId === 'pathao') return 'https://merchant.pathao.com/tracking?consignment_id=' . rawurlencode($code);
    if ($providerId === 'redx') return 'https://redx.com.bd/track-global-parcel/?trackingId=' . rawurlencode($code);
    return '';
}

function http_json_req(string $url, string $method = 'GET', array $headers = [], ?array $body = null): array {
    $ch = curl_init($url);
    $opts = [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_TIMEOUT => 20,
        CURLOPT_HTTPHEADER => $headers
    ];
    if ($body !== null) {
        $opts[CURLOPT_POSTFIELDS] = json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
    curl_setopt_array($ch, $opts);
    $raw = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    curl_close($ch);
    $json = $raw ? json_decode($raw, true) : null;
    return ['status' => $code, 'ok' => ($code >= 200 && $code < 300), 'data' => is_array($json) ? $json : [], 'raw' => trim((string)$raw), 'error' => $err];
}

function dispatch_order_to_courier(array $order, ?string $providerOverride = null, string $triggerSource = 'manual'): array {
    $cfg = get_courier_config();
    $providerId = ($providerOverride && $providerOverride !== '') ? $providerOverride : ($cfg['defaultProvider'] ?: 'steadfast');
    $p = $cfg['providers'][$providerId] ?? $cfg['providers']['steadfast'];
    $nowIso = gmdate('c');
    $codAmount = (($order['paymentStatus'] ?? '') === 'paid') ? 0 : (int)round((float)($order['total'] ?? 0));
    $parts = [];
    foreach (($order['items'] ?? []) as $i) {
        $parts[] = ($i['name'] ?? 'Item') . (!empty($i['size']) ? ' (' . $i['size'] . ')' : '') . ' ×' . (int)($i['qty'] ?? 1);
    }
    $itemSummary = substr(implode(', ', $parts) ?: 'Mat Mohol BD Parcel', 0, 220);
    $phone11 = normalize_bd_phone((string)($order['phone'] ?? ''));
    $fullAddr = implode(', ', array_filter([(string)($order['address'] ?? ''), (string)($order['district'] ?? '')]));

    $entry = [
        'courierProvider' => $providerId,
        'courierName' => (string)($p['name'] ?? $providerId),
        'consignmentId' => '',
        'trackingCode' => '',
        'courierNote' => (string)(($order['notes'] ?? '') !== '' ? $order['notes'] : ($itemSummary . ' · Mat Mohol BD')),
        'trackingUrl' => '',
        'courierStatus' => 'in_review',
        'dispatchState' => 'sandbox_booked',
        'autoDispatched' => strpos($triggerSource, 'auto') === 0,
        'triggerSource' => $triggerSource,
        'dispatchedAt' => $nowIso,
        'lastSyncedAt' => $nowIso,
        'dispatchError' => '',
        'updatedAt' => $nowIso
    ];

    try {
        if ($providerId === 'steadfast' && ($p['mode'] ?? '') === 'live' && !empty($p['apiKey']) && !empty($p['secretKey'])) {
            $base = rtrim((string)($p['baseUrl'] ?: 'https://portal.packzy.com/api/v1'), '/');
            $r = http_json_req($base . '/create_order', 'POST', [
                'Api-Key: ' . $p['apiKey'], 'Secret-Key: ' . $p['secretKey'], 'Content-Type: application/json', 'Accept: application/json'
            ], [
                'invoice' => $order['orderRef'],
                'recipient_name' => $order['customerName'],
                'recipient_phone' => $phone11,
                'recipient_address' => $fullAddr,
                'cod_amount' => $codAmount,
                'note' => $entry['courierNote']
            ]);
            $d = $r['data'];
            if ($r['ok'] && (($d['status'] ?? 0) === 200 || !empty($d['consignment']))) {
                $c = is_array($d['consignment'] ?? null) ? $d['consignment'] : $d;
                $entry['consignmentId'] = (string)($c['consignment_id'] ?? '');
                $entry['trackingCode'] = (string)($c['tracking_code'] ?? $c['consignment_id'] ?? '');
                $entry['courierStatus'] = (string)($c['status'] ?? 'in_review');
                $entry['trackingUrl'] = build_tracking_url('steadfast', $entry['trackingCode']);
                $entry['dispatchState'] = 'live_booked';
            } else {
                $entry['dispatchState'] = 'failed';
                $rawMsg = trim(strip_tags((string)($r['raw'] ?? '')));
                $errDetail = (string)($d['message'] ?? ($d['errors'] ? json_encode($d['errors']) : ($rawMsg !== '' ? $rawMsg : ('Steadfast HTTP ' . $r['status']))));
                if (stripos($errDetail, 'Account is not active') !== false) {
                    $errDetail = 'Steadfast API: Account is not active! Please activate API Parcel Creation from Steadfast Support / Dashboard.';
                }
                $entry['dispatchError'] = $errDetail;
            }
        } elseif ($providerId === 'pathao' && ($p['mode'] ?? '') === 'live' && !empty($p['clientId']) && !empty($p['clientSecret']) && !empty($p['username']) && !empty($p['password']) && !empty($p['storeId'])) {
            $base = rtrim((string)($p['liveBaseUrl'] ?: 'https://api-hermes.pathao.com'), '/');
            $tok = http_json_req($base . '/aladdin/api/v1/issue-token', 'POST', ['Content-Type: application/json', 'Accept: application/json'], [
                'client_id' => $p['clientId'], 'client_secret' => $p['clientSecret'], 'username' => $p['username'], 'password' => $p['password'], 'grant_type' => 'password'
            ]);
            if (!$tok['ok'] || empty($tok['data']['access_token'])) {
                $entry['dispatchState'] = 'failed';
                $entry['dispatchError'] = (string)($tok['data']['message'] ?? ('Pathao Auth HTTP ' . $tok['status']));
            } else {
                $qtyTotal = 0;
                foreach (($order['items'] ?? []) as $i) $qtyTotal += (int)($i['qty'] ?? 1);
                $ord = http_json_req($base . '/aladdin/api/v1/orders', 'POST', [
                    'Authorization: Bearer ' . $tok['data']['access_token'], 'Content-Type: application/json', 'Accept: application/json'
                ], [
                    'store_id' => (int)$p['storeId'],
                    'merchant_order_id' => $order['orderRef'],
                    'recipient_name' => $order['customerName'],
                    'recipient_phone' => $phone11,
                    'recipient_address' => $fullAddr,
                    'delivery_type' => 48,
                    'item_type' => 2,
                    'special_instruction' => $entry['courierNote'],
                    'item_quantity' => max(1, $qtyTotal),
                    'item_weight' => '1.0',
                    'item_description' => $itemSummary,
                    'amount_to_collect' => $codAmount
                ]);
                $cid = $ord['data']['data']['consignment_id'] ?? '';
                if ($ord['ok'] && $cid !== '') {
                    $entry['consignmentId'] = (string)$cid;
                    $entry['trackingCode'] = (string)$cid;
                    $entry['courierStatus'] = (string)($ord['data']['data']['order_status'] ?? 'Pending');
                    $entry['trackingUrl'] = build_tracking_url('pathao', $entry['trackingCode']);
                    $entry['dispatchState'] = 'live_booked';
                } else {
                    $entry['dispatchState'] = 'failed';
                    $entry['dispatchError'] = (string)($ord['data']['message'] ?? ('Pathao Order HTTP ' . $ord['status']));
                }
            }
        } elseif ($providerId === 'redx' && ($p['mode'] ?? '') === 'live' && !empty($p['accessToken'])) {
            $base = rtrim((string)($p['liveBaseUrl'] ?: 'https://openapi.redx.com.bd/v1.0.0-beta'), '/');
            $payload = [
                'customer_name' => $order['customerName'],
                'customer_phone' => $phone11,
                'delivery_area' => $order['district'] ?: 'Dhaka',
                'delivery_area_id' => (int)($p['defaultAreaId'] ?: 1),
                'customer_address' => $fullAddr,
                'merchant_invoice_id' => $order['orderRef'],
                'cash_collection_amount' => $codAmount,
                'parcel_weight' => 1000,
                'instruction' => $entry['courierNote']
            ];
            if (!empty($p['pickupStoreId'])) $payload['pickup_store_id'] = (int)$p['pickupStoreId'];
            $r = http_json_req($base . '/parcel', 'POST', [
                'API-ACCESS-TOKEN: Bearer ' . $p['accessToken'], 'Content-Type: application/json', 'Accept: application/json'
            ], $payload);
            if ($r['ok'] && !empty($r['data']['tracking_id'])) {
                $entry['consignmentId'] = (string)$r['data']['tracking_id'];
                $entry['trackingCode'] = (string)$r['data']['tracking_id'];
                $entry['courierStatus'] = 'parcel_created';
                $entry['trackingUrl'] = build_tracking_url('redx', $entry['trackingCode']);
                $entry['dispatchState'] = 'live_booked';
            } else {
                $entry['dispatchState'] = 'failed';
                $entry['dispatchError'] = (string)($r['data']['message'] ?? ('RedX HTTP ' . $r['status']));
            }
        } elseif ($providerId === 'webhook' && !empty($p['webhookUrl'])) {
            $hdrs = ['Content-Type: application/json'];
            if (!empty($p['authHeader'])) $hdrs[] = 'Authorization: ' . $p['authHeader'];
            $r = http_json_req((string)$p['webhookUrl'], 'POST', $hdrs, [
                'event' => 'order.courier_dispatch', 'store' => 'Mat Mohol BD', 'codAmount' => $codAmount, 'order' => $order
            ]);
            if ($r['ok']) {
                $d = $r['data'];
                $entry['consignmentId'] = (string)($d['consignment_id'] ?? $d['id'] ?? ('WH-' . preg_replace('/[^A-Z0-9]/i', '', (string)$order['orderRef'])));
                $entry['trackingCode'] = (string)($d['tracking_code'] ?? $d['trackingId'] ?? $entry['consignmentId']);
                $entry['courierStatus'] = (string)($d['status'] ?? 'dispatched');
                $entry['trackingUrl'] = (string)($d['tracking_url'] ?? '');
                $entry['dispatchState'] = 'live_booked';
            } else {
                $entry['dispatchState'] = 'failed';
                $entry['dispatchError'] = (string)($r['data']['message'] ?? ('Webhook HTTP ' . $r['status']));
            }
        } else {
            $prefix = ($providerId === 'pathao') ? 'PTH' : (($providerId === 'redx') ? 'RDX' : (($providerId === 'webhook') ? 'WHK' : 'SF'));
            $rand = random_int(100000, 999999);
            $entry['consignmentId'] = $prefix . $rand;
            $entry['trackingCode'] = $prefix . '-' . str_replace('MM-', '', (string)$order['orderRef']) . substr((string)$rand, 0, 3);
            $entry['trackingUrl'] = build_tracking_url($providerId, $entry['trackingCode']);
            $entry['courierStatus'] = 'in_review';
            $entry['dispatchState'] = 'sandbox_booked';
            $entry['courierNote'] = 'Auto-queued for ' . ($p['name'] ?? $providerId) . ' (' . (($p['mode'] ?? '') === 'live' ? 'Add API Keys to send live' : 'Sandbox Test Mode') . ')';
        }
    } catch (Throwable $e) {
        $entry['dispatchState'] = 'failed';
        $entry['dispatchError'] = $e->getMessage();
    }

    $courierMap = get_json_setting('order_courier_tracking');
    $courierMap[$order['orderRef']] = $entry;
    set_json_setting('order_courier_tracking', $courierMap);
    return ['entry' => $entry, 'courierMap' => $courierMap];
}

function sync_order_courier_status(array $order): array {
    $cfg = get_courier_config();
    $courierMap = get_json_setting('order_courier_tracking');
    $prev = $courierMap[$order['orderRef']] ?? null;
    if (!is_array($prev) || empty($prev['trackingCode'])) {
        return ['ok' => false, 'error' => 'Order has no courier tracking code yet. Send it to a courier first.'];
    }
    $cname = strtolower((string)($prev['courierName'] ?? ''));
    $providerId = (string)($prev['courierProvider'] ?: (strpos($cname, 'pathao') !== false ? 'pathao' : (strpos($cname, 'redx') !== false ? 'redx' : 'steadfast')));
    $p = $cfg['providers'][$providerId] ?? [];
    $nowIso = gmdate('c');
    $liveStatus = (string)($prev['courierStatus'] ?: 'in_review');
    $liveSource = 'cached';
    $note = (string)($prev['courierNote'] ?? '');

    if ($providerId === 'steadfast' && !empty($p['apiKey']) && !empty($p['secretKey'])) {
        $base = rtrim((string)($p['baseUrl'] ?: 'https://portal.packzy.com/api/v1'), '/');
        $r = http_json_req($base . '/status_by_trackingcode/' . rawurlencode((string)$prev['trackingCode']), 'GET', [
            'Api-Key: ' . $p['apiKey'], 'Secret-Key: ' . $p['secretKey'], 'Accept: application/json'
        ]);
        if ($r['ok'] && !empty($r['data']['delivery_status'])) {
            $liveStatus = (string)$r['data']['delivery_status'];
            $liveSource = 'steadfast_live_api';
        }
    } elseif ($providerId === 'pathao' && !empty($p['clientId']) && !empty($p['clientSecret']) && !empty($p['username']) && !empty($p['password'])) {
        $base = rtrim((string)((($p['mode'] ?? '') === 'live' ? $p['liveBaseUrl'] : $p['sandboxBaseUrl']) ?: 'https://api-hermes.pathao.com'), '/');
        $tok = http_json_req($base . '/aladdin/api/v1/issue-token', 'POST', ['Content-Type: application/json'], [
            'client_id' => $p['clientId'], 'client_secret' => $p['clientSecret'], 'username' => $p['username'], 'password' => $p['password'], 'grant_type' => 'password'
        ]);
        if (!empty($tok['data']['access_token'])) {
            $st = http_json_req($base . '/aladdin/api/v1/orders/' . rawurlencode((string)($prev['consignmentId'] ?: $prev['trackingCode'])) . '/info', 'GET', [
                'Authorization: Bearer ' . $tok['data']['access_token'], 'Accept: application/json'
            ]);
            if ($st['ok'] && !empty($st['data']['data']['order_status'])) {
                $liveStatus = (string)$st['data']['data']['order_status'];
                $liveSource = 'pathao_live_api';
            }
        }
    } elseif ($providerId === 'redx' && !empty($p['accessToken'])) {
        $base = rtrim((string)((($p['mode'] ?? '') === 'live' ? $p['liveBaseUrl'] : $p['sandboxBaseUrl']) ?: 'https://openapi.redx.com.bd/v1.0.0-beta'), '/');
        $r = http_json_req($base . '/parcel/track/' . rawurlencode((string)$prev['trackingCode']), 'GET', [
            'API-ACCESS-TOKEN: Bearer ' . $p['accessToken'], 'Accept: application/json'
        ]);
        if ($r['ok'] && !empty($r['data']['tracking']) && is_array($r['data']['tracking'])) {
            $latest = end($r['data']['tracking']);
            $liveStatus = (string)($latest['message_en'] ?? 'in_transit');
            $note = (string)($latest['message_bn'] ?? $latest['message_en'] ?? $note);
            $liveSource = 'redx_live_api';
        }
    } else {
        $liveSource = 'sandbox_simulator';
        $os = (string)($order['orderStatus'] ?? '');
        $liveStatus = ($os === 'Delivered') ? 'delivered' : (($os === 'Shipped') ? 'in_transit' : 'pending_pickup');
    }

    $courierMap[$order['orderRef']] = array_merge($prev, ['courierStatus' => $liveStatus, 'courierNote' => $note, 'lastSyncedAt' => $nowIso, 'updatedAt' => $nowIso]);
    set_json_setting('order_courier_tracking', $courierMap);

    $low = strtolower($liveStatus);
    if ($low === 'delivered' && ($order['orderStatus'] ?? '') !== 'Delivered') {
        sb('mm_orders?order_ref=eq.' . rawurlencode((string)$order['orderRef']), 'PATCH', ['order_status' => 'Delivered', 'updated_at' => $nowIso]);
    } elseif ((strpos($low, 'transit') !== false || strpos($low, 'picked') !== false || strpos($low, 'dispatch') !== false) && ($order['orderStatus'] ?? '') !== 'Shipped' && ($order['orderStatus'] ?? '') !== 'Delivered') {
        sb('mm_orders?order_ref=eq.' . rawurlencode((string)$order['orderRef']), 'PATCH', ['order_status' => 'Shipped', 'updated_at' => $nowIso]);
    }
    return ['ok' => true, 'liveStatus' => $liveStatus, 'liveSource' => $liveSource, 'tracking' => $courierMap[$order['orderRef']]];
}

function get_auth_user(): ?array {
    $auth = get_auth_header();
    if (stripos($auth, 'Bearer ') !== 0) return null;
    $token = trim(substr($auth, 7));
    if ($token === '') return null;
    $now = time();
    $sessions = sb('mm_sessions?token=eq.' . rawurlencode($token) . '&expires_at=gt.' . $now . '&limit=1');
    if (empty($sessions)) return null;
    $users = sb('mm_users?id=eq.' . rawurlencode((string)$sessions[0]['user_id']) . '&limit=1');
    return !empty($users) ? $users[0] : null;
}

function initiate_payment(array $gw, array $order, string $originUrl): array {
    $gid = $gw['id'];
    $cfg = is_array($gw['config_json'] ?? null) ? $gw['config_json'] : [];
    if ($gid === 'cod') return ['flow' => 'cod', 'status' => 'confirmed'];

    if ($gid === 'sslcommerz' && !empty($cfg['store_id']) && !empty($cfg['store_passwd'])) {
        $endpoint = ($gw['mode'] === 'live') ? ($cfg['live_base_url'] ?? '') : ($cfg['sandbox_base_url'] ?? '');
        if ($endpoint) {
            $ch = curl_init($endpoint);
            curl_setopt_array($ch, [
                CURLOPT_POST => true,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 15,
                CURLOPT_POSTFIELDS => http_build_query([
                    'store_id' => $cfg['store_id'],
                    'store_passwd' => $cfg['store_passwd'],
                    'total_amount' => (string)$order['total'],
                    'currency' => 'BDT',
                    'tran_id' => $order['orderRef'],
                    'success_url' => $originUrl . '/api/payments/callback/sslcommerz?status=success&ref=' . rawurlencode($order['orderRef']),
                    'fail_url' => $originUrl . '/api/payments/callback/sslcommerz?status=fail&ref=' . rawurlencode($order['orderRef']),
                    'cancel_url' => $originUrl . '/api/payments/callback/sslcommerz?status=cancel&ref=' . rawurlencode($order['orderRef']),
                    'cus_name' => $order['customerName'],
                    'cus_email' => $order['email'] ?: 'customer@matmoholbd.com',
                    'cus_add1' => $order['address'],
                    'cus_city' => $order['district'],
                    'cus_country' => 'Bangladesh',
                    'cus_phone' => $order['phone'],
                    'shipping_method' => 'Courier',
                    'product_name' => substr(implode(', ', array_map(fn($i) => $i['name'] ?? '', $order['items'])), 0, 200),
                    'product_category' => 'Home Decor',
                    'product_profile' => 'physical-goods'
                ])
            ]);
            $r = curl_exec($ch);
            curl_close($ch);
            $d = $r ? json_decode($r, true) : null;
            if (is_array($d) && ($d['status'] ?? '') === 'SUCCESS' && !empty($d['GatewayPageURL'])) {
                return ['flow' => 'redirect', 'gatewayUrl' => $d['GatewayPageURL'], 'provider' => 'sslcommerz'];
            }
        }
    }

    if ($gid === 'bkash' && !empty($cfg['app_key']) && !empty($cfg['app_secret']) && !empty($cfg['username']) && !empty($cfg['password'])) {
        $base = rtrim(($gw['mode'] === 'live') ? ($cfg['live_base_url'] ?? '') : ($cfg['sandbox_base_url'] ?? ''), '/');
        if ($base) {
            $ch = curl_init($base . '/tokenized/checkout/token/grant');
            curl_setopt_array($ch, [
                CURLOPT_POST => true,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 15,
                CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Accept: application/json', 'username: ' . $cfg['username'], 'password: ' . $cfg['password']],
                CURLOPT_POSTFIELDS => json_encode(['app_key' => $cfg['app_key'], 'app_secret' => $cfg['app_secret']])
            ]);
            $gr = curl_exec($ch);
            curl_close($ch);
            $gd = $gr ? json_decode($gr, true) : null;
            if (!empty($gd['id_token'])) {
                $ch2 = curl_init($base . '/tokenized/checkout/create');
                curl_setopt_array($ch2, [
                    CURLOPT_POST => true,
                    CURLOPT_RETURNTRANSFER => true,
                    CURLOPT_TIMEOUT => 15,
                    CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Accept: application/json', 'Authorization: ' . $gd['id_token'], 'X-APP-Key: ' . $cfg['app_key']],
                    CURLOPT_POSTFIELDS => json_encode([
                        'mode' => '0011',
                        'payerReference' => $order['phone'],
                        'callbackURL' => $originUrl . '/api/payments/callback/bkash?ref=' . rawurlencode($order['orderRef']),
                        'amount' => (string)$order['total'],
                        'currency' => 'BDT',
                        'intent' => 'sale',
                        'merchantInvoiceNumber' => $order['orderRef']
                    ])
                ]);
                $cr = curl_exec($ch2);
                curl_close($ch2);
                $cd = $cr ? json_decode($cr, true) : null;
                if (!empty($cd['bkashURL'])) {
                    return ['flow' => 'redirect', 'gatewayUrl' => $cd['bkashURL'], 'provider' => 'bkash'];
                }
            }
        }
    }

    return [
        'flow' => 'sandbox_modal',
        'provider' => $gid,
        'providerName' => $gw['name'],
        'mode' => $gw['mode'] ?? 'sandbox',
        'merchantNumber' => $cfg['merchant_number'] ?? '01406-188995'
    ];
}

/* ---------------- Main Router ---------------- */
try {
    $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    if ($method === 'OPTIONS') {
        http_response_code(204);
        exit;
    }

    $reqUri = (string)($_SERVER['REQUEST_URI'] ?? '/');
    $path = parse_url($reqUri, PHP_URL_PATH) ?: '/';
    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? 'https');
    $host = $_SERVER['HTTP_HOST'] ?? 'matmoholbd.com';
    $originUrl = $scheme . '://' . $host;

    /* ---- PUBLIC ENDPOINTS ---- */
    if ($method === 'GET' && $path === '/api/storefront') {
        $settings = get_settings_obj();
        $cats = sb('mm_categories?select=*&order=sort_order.asc,id.asc') ?: [];
        $prods = sb('mm_products?select=*&status=eq.published&order=created_at.desc,id.asc') ?: [];
        $gws = sb('mm_payment_gateways?select=*&enabled=eq.true&order=id.asc') ?: [];
        $cps = sb('mm_coupons?select=*&active=eq.true') ?: [];
        $mediaMap = !empty($settings['product_media_overrides']) ? (json_decode((string)$settings['product_media_overrides'], true) ?: []) : [];
        send_json([
            'settings' => $settings,
            'categories' => array_map(fn($c) => ['id' => $c['id'], 'name' => $c['name'], 'slug' => $c['slug'], 'subtitle' => $c['subtitle'], 'imageUrl' => $c['image_url'], 'sortOrder' => $c['sort_order']], $cats),
            'products' => array_map(fn($r) => attach_media(map_product($r), $mediaMap), $prods),
            'paymentGateways' => array_map(fn($g) => map_gateway($g, false), $gws),
            'coupons' => array_map(fn($c) => ['code' => $c['code'], 'type' => $c['discount_type'], 'amount' => $c['amount'], 'minOrder' => $c['min_order'], 'description' => $c['description']], $cps),
        ]);
    }

    if ($method === 'GET' && $path === '/api/orders/track') {
        $q = trim((string)($_GET['q'] ?? $_GET['ref'] ?? ''));
        if ($q === '') send_json(['error' => 'Provide order reference, phone, or tracking ID.'], 400);
        $courierMap = get_json_setting('order_courier_tracking');
        $matchedRefs = [];
        foreach ($courierMap as $ref => $c) {
            if (is_array($c) && !empty($c['trackingCode']) && stripos((string)$c['trackingCode'], $q) !== false) {
                $matchedRefs[] = rawurlencode((string)$ref);
            }
        }
        $enc = rawurlencode($q);
        $rows = sb("mm_orders?select=*&or=(order_ref.ilike.$enc,phone.ilike.*$enc*)&order=id.desc&limit=5") ?: [];
        if (empty($rows) && !empty($matchedRefs)) {
            $rows = sb('mm_orders?select=*&order_ref=in.(' . implode(',', $matchedRefs) . ')&order=id.desc&limit=5') ?: [];
        }
        send_json(['orders' => array_map(fn($r) => attach_courier(map_order($r), $courierMap), $rows)]);
    }

    if ($method === 'GET' && strpos($path, '/api/payments/callback/') === 0) {
        $ref = trim((string)($_GET['ref'] ?? ''));
        $status = strtolower(trim((string)($_GET['status'] ?? 'success')));
        if ($ref !== '' && $status === 'success') {
            sb('mm_orders?order_ref=eq.' . rawurlencode($ref), 'PATCH', [
                'payment_status' => 'paid',
                'order_status' => 'Confirmed',
                'updated_at' => gmdate('c')
            ]);
        }
        header('Location: /?order_paid=' . rawurlencode($ref) . '&status=' . rawurlencode($status), true, 302);
        exit;
    }

    if ($method === 'POST' && $path === '/api/coupons/validate') {
        $b = read_json_body();
        $code = strtoupper(trim((string)($b['code'] ?? '')));
        $subtotal = (float)($b['subtotal'] ?? 0);
        $rows = sb('mm_coupons?code=eq.' . rawurlencode($code) . '&active=eq.true&limit=1') ?: [];
        if (empty($rows)) send_json(['valid' => false, 'error' => 'Invalid or expired coupon code.'], 400);
        $c = $rows[0];
        if ($subtotal < (float)$c['min_order']) {
            send_json(['valid' => false, 'error' => 'Minimum order of ৳' . number_format((float)$c['min_order']) . ' required for ' . $c['code'] . '.'], 400);
        }
        $discount = ($c['discount_type'] === 'percent') ? round($subtotal * ((float)$c['amount'] / 100)) : min($subtotal, (float)$c['amount']);
        send_json(['valid' => true, 'code' => $c['code'], 'discountType' => $c['discount_type'], 'amount' => $c['amount'], 'discount' => $discount, 'description' => $c['description']]);
    }

    if ($method === 'POST' && $path === '/api/orders') {
        $b = read_json_body();
        $name = trim((string)($b['customerName'] ?? ''));
        $phone = trim((string)($b['phone'] ?? ''));
        $address = trim((string)($b['address'] ?? ''));
        $district = trim((string)($b['district'] ?? 'Dhaka Metro'));
        $email = trim((string)($b['email'] ?? ''));
        $items = is_array($b['items'] ?? null) ? $b['items'] : [];
        $paymentMethod = strtolower(trim((string)($b['paymentMethod'] ?? 'cod')));
        $promoCode = strtoupper(trim((string)($b['promoCode'] ?? '')));
        if ($name === '' || $phone === '' || $address === '' || empty($items)) {
            send_json(['error' => 'Name, phone, address, and items are required.'], 400);
        }

        $settings = get_settings_obj();
        $subtotal = 0;
        foreach ($items as $i) $subtotal += ((float)($i['priceBdt'] ?? 0)) * ((int)($i['qty'] ?? 1));
        $discount = 0;
        if ($promoCode !== '') {
            $cps = sb('mm_coupons?code=eq.' . rawurlencode($promoCode) . '&active=eq.true&limit=1') ?: [];
            if (!empty($cps) && $subtotal >= (float)$cps[0]['min_order']) {
                $c = $cps[0];
                $discount = ($c['discount_type'] === 'percent') ? round($subtotal * ((float)$c['amount'] / 100)) : min($subtotal, (float)$c['amount']);
                sb('mm_coupons?code=eq.' . rawurlencode($c['code']), 'PATCH', ['usage_count' => (int)($c['usage_count'] ?? 0) + 1]);
            } else {
                $promoCode = '';
            }
        }

        $freeMin = (float)($settings['free_shipping_min'] ?? 5000);
        $isDhaka = stripos($district, 'dhaka') !== false;
        $deliveryFee = ($isDhaka && $subtotal >= $freeMin) ? 0 : ($isDhaka ? (float)($settings['dhaka_delivery_fee'] ?? 80) : (float)($settings['outside_dhaka_fee'] ?? 150));
        $total = max(0, $subtotal - $discount + $deliveryFee);
        $orderRef = next_order_ref();

        $gws = sb('mm_payment_gateways?id=eq.' . rawurlencode($paymentMethod) . '&limit=1') ?: [];
        if (empty($gws)) {
            $gws = sb('mm_payment_gateways?id=eq.cod&limit=1') ?: [];
            $paymentMethod = 'cod';
        }
        $gw = $gws[0] ?? ['id' => 'cod', 'name' => 'Cash on Delivery', 'mode' => 'live', 'config_json' => []];
        $orderStatus = ($paymentMethod === 'cod') ? 'Confirmed' : 'Pending';

        $inserted = sb('mm_orders', 'POST', [[
            'order_ref' => $orderRef,
            'customer_name' => $name,
            'phone' => $phone,
            'email' => $email,
            'address' => $address,
            'district' => $district,
            'items_json' => $items,
            'subtotal' => $subtotal,
            'discount' => $discount,
            'promo_code' => $promoCode,
            'delivery_fee' => $deliveryFee,
            'total' => $total,
            'payment_method' => $paymentMethod,
            'payment_status' => 'unpaid',
            'transaction_id' => '',
            'order_status' => $orderStatus,
            'notes' => trim((string)($b['notes'] ?? ''))
        ]], 'return=representation');

        $orderObj = map_order($inserted[0]);
        $payment = initiate_payment($gw, $orderObj, $originUrl);
        $courierDispatch = null;
        try {
            $cCfg = get_courier_config();
            if (!empty($cCfg['autoSendEnabled']) && ($cCfg['autoTrigger'] ?? '') === 'on_checkout') {
                $disp = dispatch_order_to_courier($orderObj, null, 'auto_checkout');
                $orderObj = attach_courier($orderObj, $disp['courierMap']);
                $courierDispatch = $disp['entry'];
            }
        } catch (Throwable $e) {}
        send_json(['order' => $orderObj, 'payment' => $payment, 'courierDispatch' => $courierDispatch], 201);
    }

    if ($method === 'POST' && $path === '/api/payments/confirm') {
        $b = read_json_body();
        $orderRef = trim((string)($b['orderRef'] ?? ''));
        if ($orderRef === '') send_json(['error' => 'Missing orderRef.'], 400);
        $rows = sb('mm_orders?order_ref=eq.' . rawurlencode($orderRef) . '&limit=1') ?: [];
        if (empty($rows)) send_json(['error' => 'Order not found.'], 404);
        $row = $rows[0];
        $trxId = trim((string)($b['transactionId'] ?? '')) ?: strtoupper(substr((string)$row['payment_method'], 0, 3)) . random_int(1000000, 9999999);
        $payer = trim((string)($b['payerNumber'] ?? ''));
        $notes = ltrim(($row['notes'] ?? '') . ($payer !== '' ? ' | Paid via ' . strtoupper((string)$row['payment_method']) . " ($payer)" : ''), ' |');
        $updated = sb('mm_orders?order_ref=eq.' . rawurlencode($orderRef), 'PATCH', [
            'payment_status' => 'paid',
            'order_status' => 'Confirmed',
            'transaction_id' => $trxId,
            'notes' => $notes,
            'updated_at' => gmdate('c')
        ], 'return=representation');
        $orderObj = map_order($updated[0]);
        try {
            $cCfg = get_courier_config();
            $cmap = get_json_setting('order_courier_tracking');
            if (!empty($cCfg['autoSendEnabled']) && ($cCfg['autoTrigger'] ?? '') === 'on_confirm' && empty($cmap[$orderRef]['trackingCode'])) {
                $disp = dispatch_order_to_courier($orderObj, null, 'auto_confirm');
                $orderObj = attach_courier($orderObj, $disp['courierMap']);
            }
        } catch (Throwable $e) {}
        send_json(['ok' => true, 'order' => $orderObj]);
    }

    /* ---- ADMIN AUTH ---- */
    if ($method === 'POST' && $path === '/api/admin/login') {
        $b = read_json_body();
        $username = trim((string)($b['username'] ?? ''));
        $password = (string)($b['password'] ?? '');
        $enc = rawurlencode($username);
        $users = sb("mm_users?or=(username.ilike.$enc,email.ilike.$enc)&limit=1") ?: [];
        $pwOk = !empty($users) && (verify_password_mm($password, (string)$users[0]['password_hash']) || (trim($password) !== $password && verify_password_mm(trim($password), (string)$users[0]['password_hash'])));
        if (!$pwOk) {
            send_json(['error' => 'Invalid username or password.'], 401);
        }
        $user = $users[0];
        $token = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
        $expiresAt = time() + 7 * 86400;
        sb('mm_sessions', 'POST', [['token' => $token, 'user_id' => $user['id'], 'expires_at' => $expiresAt]]);
        send_json([
            'token' => $token,
            'user' => ['id' => $user['id'], 'username' => $user['username'], 'displayName' => $user['display_name'], 'email' => $user['email'], 'role' => $user['role']]
        ]);
    }

    if ($method === 'POST' && $path === '/api/admin/logout') {
        $auth = get_auth_header();
        if (stripos($auth, 'Bearer ') === 0) {
            sb('mm_sessions?token=eq.' . rawurlencode(trim(substr($auth, 7))), 'DELETE');
        }
        send_json(['ok' => true]);
    }

    /* ---- PROTECTED ADMIN ROUTES ---- */
    $adminUser = get_auth_user();
    if (!$adminUser) send_json(['error' => 'Unauthorized. Please log in to Mat Mohol Admin.'], 401);

    if ($method === 'GET' && $path === '/api/admin/me') {
        send_json(['user' => ['id' => $adminUser['id'], 'username' => $adminUser['username'], 'displayName' => $adminUser['display_name'], 'email' => $adminUser['email'], 'role' => $adminUser['role']]]);
    }

    if ($method === 'GET' && $path === '/api/admin/dashboard') {
        $orderRows = sb('mm_orders?select=*&order=id.desc') ?: [];
        $prodRows = sb('mm_products?select=*') ?: [];
        $orders = array_map('map_order', $orderRows);
        $products = array_map('map_product', $prodRows);

        $totalRevenue = 0; $paidRevenue = 0; $pendingOrders = 0; $phones = [];
        foreach ($orders as $o) {
            if ($o['orderStatus'] !== 'Cancelled') $totalRevenue += $o['total'];
            if ($o['paymentStatus'] === 'paid') $paidRevenue += $o['total'];
            if ($o['orderStatus'] === 'Pending' || $o['orderStatus'] === 'Processing') $pendingOrders++;
            $phones[$o['phone']] = true;
        }
        $lowStock = array_values(array_filter($products, fn($p) => $p['stock'] <= 15));

        $daily = [];
        for ($i = 6; $i >= 0; $i--) {
            $d = gmdate('Y-m-d', time() - $i * 86400);
            $daily[$d] = ['date' => $d, 'revenue' => 0, 'orders' => 0];
        }
        foreach ($orders as $o) {
            $day = substr((string)$o['createdAt'], 0, 10);
            if (isset($daily[$day]) && $o['orderStatus'] !== 'Cancelled') {
                $daily[$day]['revenue'] += $o['total'];
                $daily[$day]['orders']++;
            }
        }
        $catCounts = [];
        foreach ($products as $p) $catCounts[$p['category']] = ($catCounts[$p['category']] ?? 0) + 1;

        send_json([
            'kpis' => [
                'totalRevenue' => $totalRevenue,
                'paidRevenue' => $paidRevenue,
                'totalOrders' => count($orders),
                'pendingOrders' => $pendingOrders,
                'totalProducts' => count($products),
                'lowStockCount' => count($lowStock),
                'totalCustomers' => count($phones)
            ],
            'dailySales' => array_values($daily),
            'categoryCounts' => $catCounts,
            'recentOrders' => array_slice($orders, 0, 8),
            'lowStockProducts' => array_slice($lowStock, 0, 5)
        ]);
    }

    if ($method === 'GET' && $path === '/api/admin/products') {
        $rows = sb('mm_products?select=*&order=updated_at.desc,id.asc') ?: [];
        $mediaMap = get_json_setting('product_media_overrides');
        send_json(['products' => array_map(fn($r) => attach_media(map_product($r), $mediaMap), $rows)]);
    }

    if ($method === 'POST' && $path === '/api/admin/products') {
        $b = read_json_body();
        $pid = trim((string)($b['id'] ?? ('mm-' . bin2hex(random_bytes(3)))));
        $sizes = (!empty($b['sizes']) && is_array($b['sizes'])) ? $b['sizes'] : [['label' => 'Standard', 'price' => (float)($b['minPrice'] ?? 500)]];
        $prices = array_values(array_filter(array_map(fn($s) => (float)($s['price'] ?? 0), $sizes), fn($x) => $x > 0));
        if (empty($prices)) $prices = [500];
        $inserted = sb('mm_products', 'POST', [[
            'id' => $pid,
            'name' => trim((string)($b['name'] ?? 'Untitled Product')),
            'short_name' => trim((string)($b['shortName'] ?? $b['name'] ?? 'Product')),
            'badge' => $b['badge'] ?? null,
            'tabs_json' => $b['tabs'] ?? ['new'],
            'category' => $b['category'] ?? 'Door Mat',
            'style' => $b['style'] ?? 'Traditional',
            'color' => $b['color'] ?? 'Multi',
            'room' => $b['room'] ?? 'Living Room',
            'washable' => ($b['washable'] ?? true) !== false,
            'rating' => (float)($b['rating'] ?? 4.9),
            'reviews' => (int)($b['reviews'] ?? 12),
            'min_price' => min($prices),
            'max_price' => max($prices),
            'compare_at' => !empty($b['compareAt']) ? (float)$b['compareAt'] : null,
            'discount_label' => $b['discountLabel'] ?? null,
            'thickness' => $b['thickness'] ?? '10mm',
            'weight' => $b['weight'] ?? '1,500 gsm',
            'material' => $b['material'] ?? 'Premium Velvet + Anti-Slip Base',
            'origin' => $b['origin'] ?? 'Mat Mohol BD',
            'image_url' => $b['imageUrl'] ?? 'assets/products/carpet-maroon-room.jpg',
            'room_image_url' => $b['roomImageUrl'] ?? $b['imageUrl'] ?? 'assets/products/carpet-navy-room.jpg',
            'sizes_json' => $sizes,
            'stock' => (int)($b['stock'] ?? 50),
            'status' => $b['status'] ?? 'published'
        ]], 'return=representation');
        $mediaMap = get_json_setting('product_media_overrides');
        if (isset($b['gallery']) || array_key_exists('videoUrl', $b)) {
            $mediaMap[$pid] = ['gallery' => is_array($b['gallery'] ?? null) ? $b['gallery'] : [], 'videoUrl' => (string)($b['videoUrl'] ?? '')];
            set_json_setting('product_media_overrides', $mediaMap);
        }
        send_json(['product' => attach_media(map_product($inserted[0]), $mediaMap)], 201);
    }

    if ($method === 'PUT' && strpos($path, '/api/admin/products/') === 0) {
        $pid = rawurldecode(substr($path, strlen('/api/admin/products/')));
        $b = read_json_body();
        $patch = ['updated_at' => gmdate('c')];
        $fields = [
            'name' => 'name', 'shortName' => 'short_name', 'badge' => 'badge', 'tabs' => 'tabs_json',
            'category' => 'category', 'style' => 'style', 'color' => 'color', 'room' => 'room',
            'washable' => 'washable', 'discountLabel' => 'discount_label', 'material' => 'material',
            'imageUrl' => 'image_url', 'roomImageUrl' => 'room_image_url', 'status' => 'status'
        ];
        foreach ($fields as $inK => $dbK) {
            if (array_key_exists($inK, $b)) $patch[$dbK] = $b[$inK];
        }
        if (array_key_exists('compareAt', $b)) $patch['compare_at'] = !empty($b['compareAt']) ? (float)$b['compareAt'] : null;
        if (array_key_exists('stock', $b)) $patch['stock'] = (int)$b['stock'];
        if (!empty($b['sizes']) && is_array($b['sizes'])) {
            $prices = array_values(array_filter(array_map(fn($s) => (float)($s['price'] ?? 0), $b['sizes']), fn($x) => $x > 0));
            $patch['sizes_json'] = $b['sizes'];
            if (!empty($prices)) {
                $patch['min_price'] = min($prices);
                $patch['max_price'] = max($prices);
            }
        }
        $updated = sb('mm_products?id=eq.' . rawurlencode($pid), 'PATCH', $patch, 'return=representation');
        $mediaMap = get_json_setting('product_media_overrides');
        if (isset($b['gallery']) || array_key_exists('videoUrl', $b)) {
            $mediaMap[$pid] = ['gallery' => is_array($b['gallery'] ?? null) ? $b['gallery'] : [], 'videoUrl' => (string)($b['videoUrl'] ?? '')];
            set_json_setting('product_media_overrides', $mediaMap);
        }
        send_json(['product' => attach_media(map_product($updated[0]), $mediaMap)]);
    }

    if ($method === 'DELETE' && strpos($path, '/api/admin/products/') === 0) {
        $pid = rawurldecode(substr($path, strlen('/api/admin/products/')));
        sb('mm_products?id=eq.' . rawurlencode($pid), 'DELETE');
        send_json(['ok' => true]);
    }

    if ($method === 'GET' && $path === '/api/admin/categories') {
        $cats = sb('mm_categories?select=*&order=sort_order.asc,id.asc') ?: [];
        $prods = sb('mm_products?select=category') ?: [];
        $counts = [];
        foreach ($prods as $p) $counts[$p['category']] = ($counts[$p['category']] ?? 0) + 1;
        send_json([
            'categories' => array_map(fn($c) => [
                'id' => $c['id'], 'name' => $c['name'], 'slug' => $c['slug'], 'subtitle' => $c['subtitle'],
                'imageUrl' => $c['image_url'], 'sortOrder' => $c['sort_order'], 'productCount' => $counts[$c['name']] ?? 0
            ], $cats)
        ]);
    }

    if ($method === 'POST' && $path === '/api/admin/categories') {
        $b = read_json_body();
        $name = trim((string)($b['name'] ?? ''));
        if ($name === '') send_json(['error' => 'Category name is required.'], 400);
        sb('mm_categories', 'POST', [[
            'name' => $name, 'slug' => $name, 'subtitle' => $b['subtitle'] ?? '',
            'image_url' => $b['imageUrl'] ?? 'assets/products/carpet-navy-room.jpg', 'sort_order' => (int)($b['sortOrder'] ?? 99)
        ]]);
        send_json(['ok' => true, 'name' => $name], 201);
    }

    if ($method === 'PUT' && strpos($path, '/api/admin/categories/') === 0) {
        $cid = substr($path, strlen('/api/admin/categories/'));
        $b = read_json_body();
        $name = trim((string)($b['name'] ?? ''));
        if ($name === '') send_json(['error' => 'Category name is required.'], 400);
        $existing = sb('mm_categories?id=eq.' . rawurlencode($cid) . '&limit=1') ?: [];
        if (empty($existing)) send_json(['error' => 'Category not found.'], 404);
        $oldName = (string)$existing[0]['name'];
        $patch = [
            'name' => $name,
            'slug' => $name,
            'subtitle' => array_key_exists('subtitle', $b) ? (string)$b['subtitle'] : ($existing[0]['subtitle'] ?? ''),
            'image_url' => array_key_exists('imageUrl', $b) ? (string)$b['imageUrl'] : ($existing[0]['image_url'] ?? ''),
            'sort_order' => array_key_exists('sortOrder', $b) ? (int)$b['sortOrder'] : (int)($existing[0]['sort_order'] ?? 99)
        ];
        $updated = sb('mm_categories?id=eq.' . rawurlencode($cid), 'PATCH', $patch, 'return=representation');
        if ($oldName !== '' && $oldName !== $name) {
            sb('mm_products?category=eq.' . rawurlencode($oldName), 'PATCH', ['category' => $name]);
        }
        send_json(['ok' => true, 'category' => $updated[0] ?? $patch]);
    }

    if ($method === 'DELETE' && strpos($path, '/api/admin/categories/') === 0) {
        $cid = substr($path, strlen('/api/admin/categories/'));
        sb('mm_categories?id=eq.' . rawurlencode($cid), 'DELETE');
        send_json(['ok' => true]);
    }

    if ($method === 'GET' && $path === '/api/admin/orders') {
        $rows = sb('mm_orders?select=*&order=id.desc') ?: [];
        $courierMap = get_json_setting('order_courier_tracking');
        send_json(['orders' => array_map(fn($r) => attach_courier(map_order($r), $courierMap), $rows)]);
    }

    if ($method === 'PUT' && strpos($path, '/api/admin/orders/') === 0) {
        $oid = rawurldecode(substr($path, strlen('/api/admin/orders/')));
        $b = read_json_body();
        $patch = ['updated_at' => gmdate('c')];
        if (array_key_exists('orderStatus', $b)) $patch['order_status'] = $b['orderStatus'];
        if (array_key_exists('paymentStatus', $b)) $patch['payment_status'] = $b['paymentStatus'];
        if (array_key_exists('transactionId', $b)) $patch['transaction_id'] = $b['transactionId'];
        if (array_key_exists('notes', $b)) $patch['notes'] = $b['notes'];
        $updated = sb('mm_orders?order_ref=eq.' . rawurlencode($oid), 'PATCH', $patch, 'return=representation');
        $courierMap = get_json_setting('order_courier_tracking');
        if (array_key_exists('courierName', $b) || array_key_exists('trackingCode', $b) || array_key_exists('courierNote', $b) || array_key_exists('trackingUrl', $b)) {
            $prev = is_array($courierMap[$oid] ?? null) ? $courierMap[$oid] : [];
            $tc = trim((string)($b['trackingCode'] ?? $prev['trackingCode'] ?? ''));
            $courierMap[$oid] = array_merge($prev, [
                'courierName' => trim((string)($b['courierName'] ?? $prev['courierName'] ?? '')),
                'trackingCode' => $tc,
                'courierNote' => trim((string)($b['courierNote'] ?? $prev['courierNote'] ?? '')),
                'trackingUrl' => trim((string)($b['trackingUrl'] ?? $prev['trackingUrl'] ?? '')),
                'dispatchState' => $prev['dispatchState'] ?? ($tc !== '' ? 'manual_booked' : ''),
                'updatedAt' => gmdate('c')
            ]);
            set_json_setting('order_courier_tracking', $courierMap);
        }
        if (($b['orderStatus'] ?? '') === 'Confirmed' && empty($courierMap[$oid]['trackingCode'])) {
            try {
                $cCfg = get_courier_config();
                if (!empty($cCfg['autoSendEnabled']) && ($cCfg['autoTrigger'] ?? '') === 'on_confirm') {
                    $disp = dispatch_order_to_courier(map_order($updated[0]), null, 'auto_confirm');
                    $courierMap = $disp['courierMap'];
                }
            } catch (Throwable $e) {}
        }
        send_json(['order' => attach_courier(map_order($updated[0]), $courierMap)]);
    }

    if ($method === 'DELETE' && strpos($path, '/api/admin/orders/') === 0) {
        $oid = rawurldecode(substr($path, strlen('/api/admin/orders/')));
        sb('mm_orders?order_ref=eq.' . rawurlencode($oid), 'DELETE');
        send_json(['ok' => true]);
    }

    /* ---- ADMIN COURIER AUTOMATION & LIVE TRACKING ---- */
    if ($method === 'GET' && $path === '/api/admin/couriers') {
        $config = get_courier_config();
        $rows = sb('mm_orders?select=*&order=id.desc') ?: [];
        $courierMap = get_json_setting('order_courier_tracking');
        $orders = array_map(fn($r) => attach_courier(map_order($r), $courierMap), $rows);
        $bookedCount = 0; $autoCount = 0; $pendingDispatch = 0;
        foreach ($orders as $o) {
            if (!empty($o['trackingCode'])) $bookedCount++;
            if (!empty($o['autoDispatched'])) $autoCount++;
            if (empty($o['trackingCode']) && ($o['orderStatus'] ?? '') !== 'Cancelled' && ($o['orderStatus'] ?? '') !== 'Delivered') $pendingDispatch++;
        }
        send_json(['config' => $config, 'orders' => $orders, 'stats' => ['totalOrders' => count($orders), 'bookedCount' => $bookedCount, 'autoCount' => $autoCount, 'pendingDispatch' => $pendingDispatch]]);
    }

    if ($method === 'PUT' && $path === '/api/admin/couriers/config') {
        $b = read_json_body();
        $cur = get_courier_config();
        $provs = $cur['providers'];
        foreach (['steadfast', 'pathao', 'redx', 'webhook'] as $k) {
            if (isset($b['providers'][$k]) && is_array($b['providers'][$k])) {
                $provs[$k] = array_merge($provs[$k], $b['providers'][$k]);
            }
        }
        $next = merge_courier_config([
            'autoSendEnabled' => array_key_exists('autoSendEnabled', $b) ? (bool)$b['autoSendEnabled'] : $cur['autoSendEnabled'],
            'autoTrigger' => (string)($b['autoTrigger'] ?? $cur['autoTrigger']),
            'defaultProvider' => (string)($b['defaultProvider'] ?? $cur['defaultProvider']),
            'providers' => $provs
        ]);
        set_json_setting('courier_integrations_config', $next);
        send_json(['ok' => true, 'config' => $next]);
    }

    if ($method === 'POST' && $path === '/api/admin/couriers/test') {
        $b = read_json_body();
        $pid = strtolower(trim((string)($b['providerId'] ?? 'steadfast')));
        $cfg = get_courier_config();
        $p = $cfg['providers'][$pid] ?? null;
        if (!$p) send_json(['error' => 'Unknown courier provider.'], 404);
        if ($pid === 'steadfast') {
            if (empty($p['apiKey']) || empty($p['secretKey'])) {
                send_json(['ok' => true, 'message' => 'Steadfast Auto-Booking Sandbox Ready! Paste your Api-Key & Secret-Key from portal.packzy.com and set Live mode to send real parcels.']);
            }
            $base = rtrim((string)($p['baseUrl'] ?: 'https://portal.packzy.com/api/v1'), '/');
            $r = http_json_req($base . '/get_balance', 'GET', ['Api-Key: ' . $p['apiKey'], 'Secret-Key: ' . $p['secretKey'], 'Accept: application/json']);
            if ($r['ok'] && (($r['data']['status'] ?? 0) === 200 || array_key_exists('current_balance', $r['data']))) {
                $bal = number_format((float)($r['data']['current_balance'] ?? 0));
                $probe = http_json_req($base . '/create_order', 'POST', [
                    'Api-Key: ' . $p['apiKey'], 'Secret-Key: ' . $p['secretKey'], 'Content-Type: application/json', 'Accept: application/json'
                ], []);
                $probeMsg = trim(strip_tags((string)($probe['raw'] ?? '')));
                if ($probe['status'] === 401 || stripos($probeMsg, 'not active') !== false) {
                    send_json(['ok' => false, 'message' => "Steadfast Keys Valid (Balance: ৳{$bal}), BUT Steadfast returned: \"{$probeMsg}\". Contact Steadfast Support to activate API order creation for your account."], 400);
                }
                send_json(['ok' => true, 'message' => "Steadfast Live Connected & Active for Auto-Booking! Balance: ৳{$bal}"]);
            }
            $rawMsg = trim(strip_tags((string)($r['raw'] ?? '')));
            send_json(['ok' => false, 'message' => (string)($r['data']['message'] ?? ($rawMsg !== '' ? $rawMsg : ('Steadfast rejected credentials (HTTP ' . $r['status'] . ').')))], 400);
        }
        if ($pid === 'pathao') {
            if (empty($p['clientId']) || empty($p['clientSecret']) || empty($p['username']) || empty($p['password'])) {
                send_json(['ok' => true, 'message' => 'Pathao Auto-Booking Sandbox Ready! Add Client ID, Client Secret, Email, Password & Store ID for Live API.']);
            }
            $base = rtrim((string)(($p['mode'] === 'live') ? $p['liveBaseUrl'] : $p['sandboxBaseUrl']), '/');
            $r = http_json_req($base . '/aladdin/api/v1/issue-token', 'POST', ['Content-Type: application/json'], [
                'client_id' => $p['clientId'], 'client_secret' => $p['clientSecret'], 'username' => $p['username'], 'password' => $p['password'], 'grant_type' => 'password'
            ]);
            if ($r['ok'] && !empty($r['data']['access_token'])) {
                send_json(['ok' => true, 'message' => 'Pathao (' . strtoupper((string)$p['mode']) . ') OAuth Token Verified! Ready for auto-booking.']);
            }
            send_json(['ok' => false, 'message' => (string)($r['data']['message'] ?? ('Pathao Auth failed (HTTP ' . $r['status'] . ').'))], 400);
        }
        if ($pid === 'redx') {
            if (empty($p['accessToken'])) send_json(['ok' => true, 'message' => 'RedX Auto-Booking Sandbox Ready! Paste your API Access Token from RedX Merchant Dashboard for Live API.']);
            send_json(['ok' => true, 'message' => 'RedX (' . strtoupper((string)$p['mode']) . ') API Token saved & ready for auto-dispatch.']);
        }
        if ($pid === 'webhook') {
            if (empty($p['webhookUrl'])) send_json(['ok' => false, 'message' => 'Enter a Webhook URL first.'], 400);
            send_json(['ok' => true, 'message' => 'Webhook endpoint configured: ' . $p['webhookUrl']]);
        }
        send_json(['ok' => true, 'message' => 'Courier verified.']);
    }

    if ($method === 'POST' && $path === '/api/admin/couriers/dispatch') {
        $b = read_json_body();
        $orderRef = trim((string)($b['orderRef'] ?? ''));
        if ($orderRef === '') send_json(['error' => 'orderRef is required.'], 400);
        $rows = sb('mm_orders?order_ref=eq.' . rawurlencode($orderRef) . '&limit=1') ?: [];
        if (empty($rows)) send_json(['error' => 'Order not found.'], 404);
        $orderObj = map_order($rows[0]);
        $disp = dispatch_order_to_courier($orderObj, !empty($b['providerId']) ? (string)$b['providerId'] : null, 'manual_admin');
        send_json(['ok' => ($disp['entry']['dispatchState'] !== 'failed'), 'order' => attach_courier($orderObj, $disp['courierMap']), 'dispatch' => $disp['entry']]);
    }

    if ($method === 'POST' && $path === '/api/admin/couriers/sync') {
        $b = read_json_body();
        $orderRef = trim((string)($b['orderRef'] ?? ''));
        if ($orderRef === '') send_json(['error' => 'orderRef is required.'], 400);
        $rows = sb('mm_orders?order_ref=eq.' . rawurlencode($orderRef) . '&limit=1') ?: [];
        if (empty($rows)) send_json(['error' => 'Order not found.'], 404);
        $resSync = sync_order_courier_status(map_order($rows[0]));
        if (empty($resSync['ok'])) send_json($resSync, 400);
        send_json($resSync);
    }

    if ($method === 'GET' && $path === '/api/admin/couriers/track') {
        $q = trim((string)($_GET['q'] ?? ''));
        if ($q === '') send_json(['error' => 'Provide Order Ref, Phone, Tracking Code, or Consignment ID.'], 400);
        $courierMap = get_json_setting('order_courier_tracking');
        $ql = strtolower($q);
        $matchedRefs = [];
        foreach ($courierMap as $ref => $c) {
            if (is_array($c)) {
                $tc = strtolower((string)($c['trackingCode'] ?? ''));
                $ci = strtolower((string)($c['consignmentId'] ?? ''));
                if (($tc !== '' && strpos($tc, $ql) !== false) || ($ci !== '' && strpos($ci, $ql) !== false)) $matchedRefs[] = $ref;
            }
        }
        $rows = sb('mm_orders?select=*&or=(order_ref.ilike.*' . rawurlencode($q) . '*,phone.ilike.*' . rawurlencode($q) . '*,customer_name.ilike.*' . rawurlencode($q) . '*)&order=id.desc&limit=10') ?: [];
        if (!empty($matchedRefs)) {
            $in = implode(',', array_map('rawurlencode', $matchedRefs));
            $extra = sb('mm_orders?select=*&order_ref=in.(' . $in . ')&order=id.desc&limit=10') ?: [];
            $seen = [];
            foreach ($rows as $r) $seen[$r['order_ref']] = true;
            foreach ($extra as $r) {
                if (empty($seen[$r['order_ref']])) { $rows[] = $r; $seen[$r['order_ref']] = true; }
            }
        }
        send_json(['orders' => array_map(fn($r) => attach_courier(map_order($r), $courierMap), $rows)]);
    }

    if ($method === 'POST' && $path === '/api/admin/orders/renumber-serial') {
        $rows = sb('mm_orders?select=id,order_ref&order=id.asc') ?: [];
        $courierMap = get_json_setting('order_courier_tracking');
        $newCourierMap = [];
        $mapping = [];
        // Pass 1: temporary unique refs to avoid unique constraint collision
        foreach ($rows as $idx => $r) {
            sb('mm_orders?id=eq.' . rawurlencode((string)$r['id']), 'PATCH', ['order_ref' => 'TMP-SEQ-' . ($idx + 1)]);
        }
        // Pass 2: assign clean sequential MM-0001, MM-0002, ...
        foreach ($rows as $idx => $r) {
            $oldRef = (string)$r['order_ref'];
            $newRef = 'MM-' . str_pad((string)($idx + 1), 4, '0', STR_PAD_LEFT);
            sb('mm_orders?id=eq.' . rawurlencode((string)$r['id']), 'PATCH', ['order_ref' => $newRef]);
            $mapping[$oldRef] = $newRef;
            if (isset($courierMap[$oldRef]) && is_array($courierMap[$oldRef])) {
                $newCourierMap[$newRef] = $courierMap[$oldRef];
            }
        }
        set_json_setting('order_courier_tracking', $newCourierMap);
        sb('mm_settings', 'POST', [['key' => 'order_seq_counter', 'value' => (string)count($rows)]], 'resolution=merge-duplicates');
        send_json(['ok' => true, 'count' => count($rows), 'mapping' => $mapping]);
    }

    /* ---- ADMIN INVOICE SYSTEM (AUTO ORDER INVOICES + MANUAL INVOICES) ---- */
    if ($method === 'GET' && $path === '/api/admin/invoices') {
        $rows = sb('mm_orders?select=*&order=id.desc') ?: [];
        $courierMap = get_json_setting('order_courier_tracking');
        $manualWrap = get_json_setting('manual_invoices_list');
        $manualList = (isset($manualWrap['items']) && is_array($manualWrap['items'])) ? $manualWrap['items'] : [];

        $autoInvoices = array_map(function($r) use ($courierMap) {
            $o = attach_courier(map_order($r), $courierMap);
            $paid = (($o['paymentStatus'] ?? '') === 'paid');
            $total = (float)($o['total'] ?? 0);
            return [
                'id' => 'auto-' . $o['orderRef'],
                'invoiceNo' => format_auto_invoice_no((string)$o['orderRef']),
                'type' => 'auto',
                'orderRef' => $o['orderRef'],
                'issueDate' => substr((string)$o['createdAt'], 0, 10),
                'dueDate' => substr((string)$o['createdAt'], 0, 10),
                'customerName' => $o['customerName'],
                'phone' => $o['phone'],
                'email' => $o['email'],
                'address' => $o['address'],
                'district' => $o['district'],
                'items' => array_map(fn($i) => [
                    'name' => (string)($i['name'] ?? 'Item'),
                    'size' => (string)($i['size'] ?? ''),
                    'qty' => max(1, (int)($i['qty'] ?? 1)),
                    'unitPrice' => (float)($i['priceBdt'] ?? $i['unitPrice'] ?? 0)
                ], is_array($o['items'] ?? null) ? $o['items'] : []),
                'subtotal' => (float)($o['subtotal'] ?? 0),
                'discount' => (float)($o['discount'] ?? 0),
                'promoCode' => (string)($o['promoCode'] ?? ''),
                'deliveryFee' => (float)($o['deliveryFee'] ?? 0),
                'total' => $total,
                'advancePaid' => $paid ? $total : 0,
                'balanceDue' => $paid ? 0 : $total,
                'paymentMethod' => strtoupper((string)($o['paymentMethod'] ?? 'COD')),
                'paymentStatus' => $paid ? 'paid' : 'unpaid',
                'transactionId' => (string)($o['transactionId'] ?? ''),
                'orderStatus' => (string)($o['orderStatus'] ?? 'Pending'),
                'courierName' => (string)($o['courierName'] ?? ''),
                'trackingCode' => (string)($o['trackingCode'] ?? ''),
                'notes' => (string)($o['notes'] ?? ''),
                'createdAt' => (string)$o['createdAt'],
                'sortId' => (int)($o['id'] ?? 0)
            ];
        }, $rows);

        $all = array_merge($manualList, $autoInvoices);
        usort($all, function($a, $b) {
            $cmp = strcmp((string)($b['createdAt'] ?? ''), (string)($a['createdAt'] ?? ''));
            if ($cmp !== 0) return $cmp;
            return ((int)($b['sortId'] ?? 0)) <=> ((int)($a['sortId'] ?? 0));
        });
        $totalBilled = 0; $totalPaid = 0; $totalDue = 0;
        foreach ($all as $inv) {
            if (($inv['orderStatus'] ?? '') === 'Cancelled') continue;
            $totalBilled += (float)($inv['total'] ?? 0);
            $totalPaid += (float)($inv['advancePaid'] ?? 0);
            $totalDue += (float)($inv['balanceDue'] ?? 0);
        }
        send_json([
            'invoices' => $all,
            'nextManualInvoiceNo' => next_manual_invoice_no($manualList, false),
            'stats' => [
                'totalCount' => count($all),
                'autoCount' => count($autoInvoices),
                'manualCount' => count($manualList),
                'totalBilled' => $totalBilled,
                'totalPaid' => $totalPaid,
                'totalDue' => $totalDue
            ]
        ]);
    }

    if ($method === 'POST' && $path === '/api/admin/invoices') {
        $b = read_json_body();
        $name = trim((string)($b['customerName'] ?? ''));
        $items = is_array($b['items'] ?? null) ? $b['items'] : [];
        if ($name === '' || empty($items)) send_json(['error' => 'Customer name and at least 1 item are required.'], 400);

        $cleanItems = [];
        $subtotal = 0;
        foreach ($items as $it) {
            $iname = trim((string)($it['name'] ?? ''));
            if ($iname === '') continue;
            $qty = max(1, (int)($it['qty'] ?? 1));
            $up = max(0, (float)($it['unitPrice'] ?? $it['priceBdt'] ?? 0));
            $subtotal += $qty * $up;
            $cleanItems[] = ['name' => $iname, 'size' => trim((string)($it['size'] ?? '')), 'qty' => $qty, 'unitPrice' => $up];
        }
        if (empty($cleanItems)) send_json(['error' => 'Add at least one valid item with a name.'], 400);

        $discount = max(0, (float)($b['discount'] ?? 0));
        $deliveryFee = max(0, (float)($b['deliveryFee'] ?? 0));
        $total = max(0, $subtotal - $discount + $deliveryFee);
        $payStatus = strtolower(trim((string)($b['paymentStatus'] ?? 'unpaid')));
        $advance = ($payStatus === 'paid') ? $total : min($total, max(0, (float)($b['advancePaid'] ?? 0)));
        $due = max(0, $total - $advance);
        if ($advance >= $total && $total > 0) $payStatus = 'paid';
        elseif ($advance > 0 && $due > 0) $payStatus = 'partial';

        $wrap = get_json_setting('manual_invoices_list');
        $list = (isset($wrap['items']) && is_array($wrap['items'])) ? $wrap['items'] : [];
        $id = 'man-' . round(microtime(true) * 1000) . '-' . random_int(100, 999);
        $autoNo = next_manual_invoice_no($list, true);
        $invNo = trim((string)($b['invoiceNo'] ?? '')) ?: $autoNo;
        $now = gmdate('Y-m-d H:i:s');
        $inv = [
            'id' => $id,
            'invoiceNo' => $invNo,
            'type' => 'manual',
            'orderRef' => trim((string)($b['orderRef'] ?? '')),
            'issueDate' => trim((string)($b['issueDate'] ?? '')) ?: gmdate('Y-m-d'),
            'dueDate' => trim((string)($b['dueDate'] ?? '')) ?: gmdate('Y-m-d'),
            'customerName' => $name,
            'phone' => trim((string)($b['phone'] ?? '')),
            'email' => trim((string)($b['email'] ?? '')),
            'address' => trim((string)($b['address'] ?? '')),
            'district' => trim((string)($b['district'] ?? 'Dhaka Metro')),
            'items' => $cleanItems,
            'subtotal' => $subtotal,
            'discount' => $discount,
            'promoCode' => trim((string)($b['promoCode'] ?? '')),
            'deliveryFee' => $deliveryFee,
            'total' => $total,
            'advancePaid' => $advance,
            'balanceDue' => $due,
            'paymentMethod' => trim((string)($b['paymentMethod'] ?? 'Cash on Delivery')),
            'paymentStatus' => $payStatus,
            'transactionId' => trim((string)($b['transactionId'] ?? '')),
            'orderStatus' => ($payStatus === 'paid') ? 'Confirmed' : 'Pending',
            'courierName' => trim((string)($b['courierName'] ?? '')),
            'trackingCode' => trim((string)($b['trackingCode'] ?? '')),
            'notes' => trim((string)($b['notes'] ?? 'Thank you for shopping with Mat Mohol BD!')),
            'createdAt' => $now
        ];
        array_unshift($list, $inv);
        set_json_setting('manual_invoices_list', ['items' => $list]);
        send_json(['ok' => true, 'invoice' => $inv], 201);
    }

    if ($method === 'PUT' && strpos($path, '/api/admin/invoices/') === 0) {
        $invId = rawurldecode(substr($path, strlen('/api/admin/invoices/')));
        $b = read_json_body();
        $wrap = get_json_setting('manual_invoices_list');
        $list = (isset($wrap['items']) && is_array($wrap['items'])) ? $wrap['items'] : [];
        $found = false;
        $updatedInv = null;
        foreach ($list as $idx => $old) {
            if (($old['id'] ?? '') === $invId) {
                $items = is_array($b['items'] ?? null) ? $b['items'] : ($old['items'] ?? []);
                $cleanItems = [];
                $subtotal = 0;
                foreach ($items as $it) {
                    $iname = trim((string)($it['name'] ?? ''));
                    if ($iname === '') continue;
                    $qty = max(1, (int)($it['qty'] ?? 1));
                    $up = max(0, (float)($it['unitPrice'] ?? $it['priceBdt'] ?? 0));
                    $subtotal += $qty * $up;
                    $cleanItems[] = ['name' => $iname, 'size' => trim((string)($it['size'] ?? '')), 'qty' => $qty, 'unitPrice' => $up];
                }
                $discount = max(0, (float)($b['discount'] ?? $old['discount'] ?? 0));
                $deliveryFee = max(0, (float)($b['deliveryFee'] ?? $old['deliveryFee'] ?? 0));
                $total = max(0, $subtotal - $discount + $deliveryFee);
                $payStatus = strtolower(trim((string)($b['paymentStatus'] ?? $old['paymentStatus'] ?? 'unpaid')));
                $advance = ($payStatus === 'paid') ? $total : min($total, max(0, (float)($b['advancePaid'] ?? $old['advancePaid'] ?? 0)));
                $due = max(0, $total - $advance);
                if ($advance >= $total && $total > 0) $payStatus = 'paid';
                elseif ($advance > 0 && $due > 0) $payStatus = 'partial';

                $updatedInv = array_merge($old, [
                    'invoiceNo' => trim((string)($b['invoiceNo'] ?? $old['invoiceNo'])),
                    'issueDate' => trim((string)($b['issueDate'] ?? $old['issueDate'])),
                    'dueDate' => trim((string)($b['dueDate'] ?? $old['dueDate'])),
                    'customerName' => trim((string)($b['customerName'] ?? $old['customerName'])),
                    'phone' => trim((string)($b['phone'] ?? $old['phone'])),
                    'email' => trim((string)($b['email'] ?? $old['email'])),
                    'address' => trim((string)($b['address'] ?? $old['address'])),
                    'district' => trim((string)($b['district'] ?? $old['district'])),
                    'items' => $cleanItems,
                    'subtotal' => $subtotal,
                    'discount' => $discount,
                    'deliveryFee' => $deliveryFee,
                    'total' => $total,
                    'advancePaid' => $advance,
                    'balanceDue' => $due,
                    'paymentMethod' => trim((string)($b['paymentMethod'] ?? $old['paymentMethod'])),
                    'paymentStatus' => $payStatus,
                    'transactionId' => trim((string)($b['transactionId'] ?? $old['transactionId'])),
                    'courierName' => trim((string)($b['courierName'] ?? $old['courierName'])),
                    'trackingCode' => trim((string)($b['trackingCode'] ?? $old['trackingCode'])),
                    'notes' => trim((string)($b['notes'] ?? $old['notes']))
                ]);
                $list[$idx] = $updatedInv;
                $found = true;
                break;
            }
        }
        if (!$found) send_json(['error' => 'Manual invoice not found.'], 404);
        set_json_setting('manual_invoices_list', ['items' => $list]);
        send_json(['ok' => true, 'invoice' => $updatedInv]);
    }

    if ($method === 'DELETE' && strpos($path, '/api/admin/invoices/') === 0) {
        $invId = rawurldecode(substr($path, strlen('/api/admin/invoices/')));
        $wrap = get_json_setting('manual_invoices_list');
        $list = (isset($wrap['items']) && is_array($wrap['items'])) ? $wrap['items'] : [];
        $next = array_values(array_filter($list, fn($i) => ($i['id'] ?? '') !== $invId));
        set_json_setting('manual_invoices_list', ['items' => $next]);
        send_json(['ok' => true]);
    }

    if ($method === 'GET' && $path === '/api/admin/payments') {
        $rows = sb('mm_payment_gateways?select=*&order=id.asc') ?: [];
        send_json(['gateways' => array_map(fn($g) => map_gateway($g, true), $rows)]);
    }

    if ($method === 'PUT' && strpos($path, '/api/admin/payments/') === 0) {
        $gid = rawurldecode(substr($path, strlen('/api/admin/payments/')));
        $b = read_json_body();
        $existing = sb('mm_payment_gateways?id=eq.' . rawurlencode($gid) . '&limit=1') ?: [];
        if (empty($existing)) send_json(['error' => 'Gateway not found.'], 404);
        $mergedCfg = array_merge($existing[0]['config_json'] ?? [], is_array($b['config'] ?? null) ? $b['config'] : []);
        $updated = sb('mm_payment_gateways?id=eq.' . rawurlencode($gid), 'PATCH', [
            'enabled' => (bool)($b['enabled'] ?? false),
            'mode' => $b['mode'] ?? $existing[0]['mode'],
            'config_json' => $mergedCfg,
            'updated_at' => gmdate('c')
        ], 'return=representation');
        send_json(['gateway' => map_gateway($updated[0], true)]);
    }

    if ($method === 'POST' && $path === '/api/admin/payments/test') {
        $b = read_json_body();
        $gid = trim((string)($b['id'] ?? ''));
        $rows = sb('mm_payment_gateways?id=eq.' . rawurlencode($gid) . '&limit=1') ?: [];
        if (empty($rows)) send_json(['error' => 'Gateway not found.'], 404);
        $gw = $rows[0];
        $cfg = $gw['config_json'] ?? [];
        if ($gid === 'cod') send_json(['ok' => true, 'message' => 'Cash on Delivery is active and ready.']);
        if ($gid === 'bkash') {
            $missing = array_values(array_filter(['app_key', 'app_secret', 'username', 'password'], fn($k) => empty($cfg[$k])));
            send_json(['ok' => true, 'message' => $missing ? 'Sandbox Simulator Ready. Add ' . implode(', ', $missing) . ' for live bKash API.' : 'bKash (' . strtoupper($gw['mode']) . ') credentials saved & ready.']);
        }
        if ($gid === 'sslcommerz') {
            send_json(['ok' => true, 'message' => (empty($cfg['store_id']) || empty($cfg['store_passwd'])) ? 'Sandbox Simulator Ready. Add Store ID & Password for live SSLCommerz.' : "SSLCommerz (" . strtoupper($gw['mode']) . ") Store '{$cfg['store_id']}' ready."]);
        }
        if ($gid === 'nagad') {
            send_json(['ok' => true, 'message' => (empty($cfg['merchant_id']) || empty($cfg['private_key'])) ? 'Sandbox Simulator Ready. Add Merchant ID & RSA Keys for live Nagad.' : "Nagad (" . strtoupper($gw['mode']) . ") Merchant '{$cfg['merchant_id']}' configured."]);
        }
        if ($gid === 'stripe') {
            send_json(['ok' => true, 'message' => (empty($cfg['publishable_key']) || empty($cfg['secret_key'])) ? 'Sandbox Simulator Ready. Add pk_/sk_ keys for live Stripe.' : "Stripe (" . strtoupper($gw['mode']) . ") keys configured."]);
        }
        send_json(['ok' => true, 'message' => 'Gateway verified.']);
    }

    if ($method === 'GET' && $path === '/api/admin/coupons') {
        $rows = sb('mm_coupons?select=*&order=code.asc') ?: [];
        send_json(['coupons' => array_map(fn($c) => ['code' => $c['code'], 'discountType' => $c['discount_type'], 'amount' => $c['amount'], 'minOrder' => $c['min_order'], 'active' => (bool)$c['active'], 'usageCount' => $c['usage_count'], 'description' => $c['description']], $rows)]);
    }

    if ($method === 'POST' && $path === '/api/admin/coupons') {
        $b = read_json_body();
        $code = strtoupper(trim((string)($b['code'] ?? '')));
        if ($code === '') send_json(['error' => 'Code required.'], 400);
        sb('mm_coupons', 'POST', [[
            'code' => $code, 'discount_type' => $b['discountType'] ?? 'percent',
            'amount' => (float)($b['amount'] ?? 10), 'min_order' => (float)($b['minOrder'] ?? 0),
            'active' => ($b['active'] ?? true) !== false, 'description' => $b['description'] ?? ''
        ]], 'resolution=merge-duplicates');
        send_json(['ok' => true, 'code' => $code], 201);
    }

    if ($method === 'DELETE' && strpos($path, '/api/admin/coupons/') === 0) {
        $code = strtoupper(rawurldecode(substr($path, strlen('/api/admin/coupons/'))));
        sb('mm_coupons?code=eq.' . rawurlencode($code), 'DELETE');
        send_json(['ok' => true]);
    }

    if ($method === 'GET' && $path === '/api/admin/customers') {
        $rows = sb('mm_orders?select=*&order=id.desc') ?: [];
        $map = [];
        foreach ($rows as $r) {
            $k = trim((string)($r['phone'] ?? ''));
            if (!isset($map[$k])) {
                $map[$k] = ['name' => $r['customer_name'], 'phone' => $r['phone'], 'email' => $r['email'] ?? '', 'address' => $r['address'], 'district' => $r['district'], 'orderCount' => 0, 'totalSpent' => 0, 'lastOrder' => $r['created_at']];
            }
            $map[$k]['orderCount']++;
            if (($r['order_status'] ?? '') !== 'Cancelled') $map[$k]['totalSpent'] += (float)($r['total'] ?? 0);
        }
        send_json(['customers' => array_values($map)]);
    }

    if ($method === 'GET' && $path === '/api/admin/media') {
        $media = array_map(fn($n) => ['name' => $n, 'url' => 'assets/products/' . $n, 'source' => 'catalog'], $STATIC_CATALOG_MEDIA);
        $ch = curl_init($SUPABASE_URL . '/storage/v1/object/list/mm-media');
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 15,
            CURLOPT_HTTPHEADER => ['apikey: ' . $SERVICE_KEY, 'Authorization: Bearer ' . $SERVICE_KEY, 'Content-Type: application/json'],
            CURLOPT_POSTFIELDS => json_encode(['limit' => 100, 'offset' => 0, 'sortBy' => ['column' => 'created_at', 'order' => 'desc']])
        ]);
        $r = curl_exec($ch);
        curl_close($ch);
        $uploaded = $r ? json_decode($r, true) : null;
        if (is_array($uploaded)) {
            foreach ($uploaded as $f) {
                if (!empty($f['name']) && $f['name'][0] !== '.') {
                    array_unshift($media, ['name' => $f['name'], 'url' => $SUPABASE_URL . '/storage/v1/object/public/mm-media/' . rawurlencode($f['name']), 'source' => 'uploads']);
                }
            }
        }
        send_json(['media' => $media]);
    }

    if ($method === 'POST' && $path === '/api/admin/media/sign-upload') {
        $b = read_json_body();
        $safe = preg_replace('/[^a-zA-Z0-9._-]/', '_', (string)($b['filename'] ?? ('vid_' . time() . '.mp4')));
        $uniqueName = round(microtime(true) * 1000) . '_' . $safe;
        $ch = curl_init($SUPABASE_URL . '/storage/v1/object/upload/sign/mm-media/' . rawurlencode($uniqueName));
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 20,
            CURLOPT_HTTPHEADER => ['apikey: ' . $SERVICE_KEY, 'Authorization: Bearer ' . $SERVICE_KEY, 'Content-Type: application/json', 'x-upsert: true'],
            CURLOPT_POSTFIELDS => '{}'
        ]);
        $r = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        $d = $r ? json_decode($r, true) : null;
        if ($code < 200 || $code >= 300 || empty($d['url'])) {
            send_json(['error' => ($d['message'] ?? $d['error'] ?? 'Could not create signed upload URL.')], 500);
        }
        $rawUrl = (string)$d['url'];
        if (strpos($rawUrl, 'http') === 0) {
            $signedUrl = $rawUrl;
        } else {
            $signedPath = (strpos($rawUrl, '/storage/v1/') === 0) ? $rawUrl : ('/storage/v1' . (strpos($rawUrl, '/') === 0 ? $rawUrl : '/' . $rawUrl));
            $signedUrl = $SUPABASE_URL . $signedPath;
        }
        send_json([
            'ok' => true,
            'name' => $uniqueName,
            'signedUrl' => $signedUrl,
            'publicUrl' => $SUPABASE_URL . '/storage/v1/object/public/mm-media/' . rawurlencode($uniqueName)
        ]);
    }

    if ($method === 'POST' && $path === '/api/admin/media/upload') {
        $b = read_json_body();
        $safe = preg_replace('/[^a-zA-Z0-9._-]/', '_', (string)($b['filename'] ?? ('img_' . time() . '.jpg')));
        $uniqueName = round(microtime(true) * 1000) . '_' . $safe;
        $dataUrl = (string)($b['dataUrl'] ?? '');
        $contentType = 'image/jpeg';
        if (preg_match('/^data:([^;]+);base64,/', $dataUrl, $m)) $contentType = $m[1];
        $rawB64 = strpos($dataUrl, ',') !== false ? explode(',', $dataUrl, 2)[1] : $dataUrl;
        $bin = base64_decode($rawB64);
        $ch = curl_init($SUPABASE_URL . '/storage/v1/object/mm-media/' . rawurlencode($uniqueName));
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 30,
            CURLOPT_HTTPHEADER => ['apikey: ' . $SERVICE_KEY, 'Authorization: Bearer ' . $SERVICE_KEY, 'Content-Type: ' . $contentType, 'x-upsert: true'],
            CURLOPT_POSTFIELDS => $bin
        ]);
        curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($code < 200 || $code >= 300) send_json(['error' => 'Supabase Storage upload failed.'], 500);
        send_json(['ok' => true, 'name' => $uniqueName, 'url' => $SUPABASE_URL . '/storage/v1/object/public/mm-media/' . rawurlencode($uniqueName)], 201);
    }

    if ($method === 'DELETE' && strpos($path, '/api/admin/media/') === 0) {
        $fname = rawurldecode(substr($path, strlen('/api/admin/media/')));
        $ch = curl_init($SUPABASE_URL . '/storage/v1/object/mm-media/' . rawurlencode($fname));
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => 'DELETE',
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => ['apikey: ' . $SERVICE_KEY, 'Authorization: Bearer ' . $SERVICE_KEY]
        ]);
        curl_exec($ch);
        curl_close($ch);
        send_json(['ok' => true]);
    }

    if ($method === 'GET' && $path === '/api/admin/settings') {
        send_json(['settings' => get_settings_obj()]);
    }

    if ($method === 'PUT' && $path === '/api/admin/settings') {
        $b = read_json_body();
        $rows = [];
        foreach ($b as $k => $v) $rows[] = ['key' => (string)$k, 'value' => (string)$v];
        sb('mm_settings', 'POST', $rows, 'resolution=merge-duplicates');
        send_json(['settings' => get_settings_obj()]);
    }

    if ($method === 'POST' && $path === '/api/admin/password') {
        $b = read_json_body();
        if (!verify_password_mm((string)($b['currentPassword'] ?? ''), (string)$adminUser['password_hash'])) {
            send_json(['error' => 'Current password is incorrect.'], 400);
        }
        $newPw = (string)($b['newPassword'] ?? '');
        if (strlen($newPw) < 6) send_json(['error' => 'New password must be at least 6 characters.'], 400);
        sb('mm_users?id=eq.' . rawurlencode((string)$adminUser['id']), 'PATCH', ['password_hash' => hash_password_mm($newPw)]);
        send_json(['ok' => true, 'message' => 'Admin password updated in Supabase!']);
    }

    send_json(['error' => 'API route not found.'], 404);
} catch (Throwable $e) {
    send_json(['error' => $e->getMessage() ?: 'Internal server error'], 500);
}
