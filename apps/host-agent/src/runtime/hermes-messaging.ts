// Author: RAUSHAN KUMAR CHAUDHARY
import { randomUUID } from 'node:crypto';
import { HERMES_RUN_USER } from '@servix/ai';
import type {
  HermesGatewayBackend,
  HermesMessagingActionResult,
  HermesMessagingOverview,
  HermesWhatsAppOnboardingStatus,
  RuntimeDetection,
} from '@servix/types';
import type {
  ApplyHermesWhatsAppInput,
  ApproveHermesPairingInput,
  RevokeHermesPairingInput,
  StartHermesWhatsAppInput,
  UpdateHermesPlatformInput,
} from '@servix/validation';
import { AgentError } from '../http.js';
import { hermesBaseDir, runtimeEnv } from './paths.js';
import type { Target } from './target.js';

const q = (v: string) => `'${v.replace(/'/g, `'\\''`)}'`;

const SERVICE_NAME = 'servix-hermes-gateway';
const WA_TTL_MS = 10 * 60_000;

const SAFE_SLUG = /^[a-z0-9_-]{2,48}$/;

interface WhatsAppSessionState {
  pairingId: string;
  base: string;
  home: string;
  mode: 'bot' | 'self-chat';
  allowedUsers: string;
  status: HermesWhatsAppOnboardingStatus['status'];
  qrPayload: string | null;
  qrSvg: string | null;
  expiresAt: string;
  expiresAtMs: number;
  accountId: string | null;
  accountName: string | null;
  accountPhone: string | null;
  error: string | null;
  active: boolean;
}

const waSessions = new Map<string, WhatsAppSessionState>();

/**
 * Self-contained Python helper run inside Hermes's own bootstrapped runtime under the unprivileged
 * `servix-hermes` user. Does NOT import FastAPI (`web_server_messaging`), relying solely on Hermes core
 * gateway/config/pairing modules so it works with or without optional web-dashboard packages.
 */
const HERMES_MESSAGING_PY = `
import contextlib, io, json, os, re, sys
from pathlib import Path

from gateway.config import Platform, SHARED_LISTENER_MIRROR_PLATFORMS, load_gateway_config
from gateway.config_env import builtin_platform_status
from gateway.pairing import PairingStore
from gateway.platform_registry import platform_registry
from gateway.status import (
    get_running_pid_cached,
    get_runtime_status_running_pid,
    read_runtime_status,
    resolve_gateway_liveness,
    retained_gateway_state,
)
from hermes_cli.catalog_platform_listing import available_catalog_platforms, install_catalog_platform, refresh_platform_plugins
from hermes_cli.config import OPTIONAL_ENV_VARS, get_hermes_home, load_config, load_env, remove_env_value, save_env_value, write_platform_config_field
from hermes_cli.profile_channels import platform_env_prefixes
from hermes_cli.setup_hidden_env import is_setup_hidden_env

PLATFORM_OVERRIDES = {
    "api_server": {
        "name": "API server",
        "description": "Expose Hermes as an OpenAI-compatible HTTP API for tools like Open WebUI.",
        "docs_url": "https://hermes-agent.nousresearch.com/docs/user-guide/messaging/",
        "env_vars": ("API_SERVER_ENABLED", "API_SERVER_KEY", "API_SERVER_PORT", "API_SERVER_HOST", "API_SERVER_MODEL_NAME"),
        "required_env": (),
    },
    "webhook": {
        "name": "Webhooks",
        "description": "Receive events from GitHub, GitLab, and other webhook sources.",
        "docs_url": "https://hermes-agent.nousresearch.com/docs/user-guide/messaging/webhooks/",
        "env_vars": ("WEBHOOK_ENABLED", "WEBHOOK_PORT", "WEBHOOK_SECRET"),
        "required_env": (),
    },
    "msgraph_webhook": {
        "name": "Microsoft Graph Webhook",
        "description": "Receive Microsoft Graph change notifications (Teams meetings, Outlook, ...).",
        "docs_url": "https://hermes-agent.nousresearch.com/docs/user-guide/messaging/msgraph-webhook",
        "required_env": (),
    },
    "relay": {
        "name": "Relay (experimental)",
        "description": "Generic relay adapter fronted by the Hermes Relay connector.",
        "docs_url": "",
        "required_env": (),
    },
}

PLATFORM_ORDER = (
    "telegram", "discord", "slack", "whatsapp", "whatsapp_cloud",
    "mattermost", "matrix", "signal", "email", "sms",
    "google_chat", "teams", "line", "bluebubbles", "api_server", "webhook",
)

MESSAGING_KEYS_PAGE_KEYS = frozenset({"GATEWAY_ALLOW_ALL_USERS", "GATEWAY_PROXY_KEY", "GATEWAY_PROXY_URL"})

ENV_FALLBACKS = {
    "SIGNAL_HTTP_URL": {"description": "signal-cli REST API base URL, e.g. http://127.0.0.1:8080", "prompt": "Signal bridge URL", "url": "https://github.com/bbernhard/signal-cli-rest-api"},
    "SIGNAL_ACCOUNT": {"description": "Signal account phone number registered with the bridge", "prompt": "Signal account"},
    "SIGNAL_ALLOWED_USERS": {"description": "Comma-separated Signal users allowed to use the bot", "prompt": "Allowed Signal users"},
    "WHATSAPP_ENABLED": {"description": "Enable the WhatsApp gateway adapter", "prompt": "Enable WhatsApp", "advanced": True},
    "WHATSAPP_MODE": {"description": "WhatsApp bridge mode (bot or self-chat)", "prompt": "WhatsApp mode", "advanced": True},
    "WHATSAPP_DM_POLICY": {"description": "How WhatsApp direct messages are authorized (pairing or allowlist)", "prompt": "WhatsApp DM policy", "advanced": True},
    "WHATSAPP_ALLOWED_USERS": {"description": "Comma-separated WhatsApp phone numbers or JIDs allowed to use the bot", "prompt": "Allowed WhatsApp users"},
    "EMAIL_ADDRESS": {"description": "Email address to send and receive from", "prompt": "Email address"},
    "EMAIL_PASSWORD": {"description": "Email account password or app password", "prompt": "Email password", "password": True},
    "EMAIL_IMAP_HOST": {"description": "IMAP server host (e.g. imap.gmail.com)", "prompt": "IMAP host"},
    "EMAIL_SMTP_HOST": {"description": "SMTP server host (e.g. smtp.gmail.com)", "prompt": "SMTP host"},
    "TWILIO_ACCOUNT_SID": {"description": "Twilio Account SID", "prompt": "Twilio Account SID", "url": "https://www.twilio.com/console"},
    "TWILIO_AUTH_TOKEN": {"description": "Twilio Auth Token", "prompt": "Twilio Auth Token", "password": True},
    "DINGTALK_CLIENT_ID": {"description": "DingTalk client ID (App key)", "prompt": "Client ID"},
    "DINGTALK_CLIENT_SECRET": {"description": "DingTalk client secret (App secret)", "prompt": "Client secret", "password": True},
    "QQ_APP_ID": {"description": "QQ Bot App ID from QQ Open Platform (q.qq.com)", "prompt": "QQ App ID", "url": "https://q.qq.com"},
    "QQ_CLIENT_SECRET": {"description": "QQ Bot Client Secret from QQ Open Platform", "prompt": "QQ Client Secret", "password": True},
}

ALLOWLIST_RE = re.compile(r"_ALLOWED(?:_[A-Z]+)?$")

def redacted_preview(value):
    s = (value or "").strip()
    if not s:
        return None
    if len(s) >= 12:
        return f"{s[:4]}••••{s[-4:]}"
    return "••••••••"

def is_redacted(value):
    s = (value or "").strip()
    return "••••" in s or "…" in s

def build_catalog():
    plugin_map = {}
    with contextlib.suppress(Exception):
        refresh_platform_plugins()
        for entry in platform_registry.plugin_entries():
            plugin_map[entry.name] = entry

    env_table = dict(OPTIONAL_ENV_VARS)
    try:
        from hermes_cli.config import _manifest_env_info, _platform_plugin_manifests
        env_table.update(_manifest_env_info(_platform_plugin_manifests(source="user")))
    except Exception:
        pass

    seen = set()
    entries = []
    builtin = [m.value for m in Platform.__members__.values() if m.value != "local"]
    for pid in builtin + list(plugin_map):
        if pid in seen:
            continue
        seen.add(pid)
        pe = plugin_map.get(pid)
        override = PLATFORM_OVERRIDES.get(pid) or ({
            "name": pe.dashboard_label,
            "description": pe.dashboard_description,
            "docs_url": pe.docs_url,
            **({"env_vars": pe.dashboard_env_vars} if pe.dashboard_env_vars else {}),
            **({"required_env": pe.dashboard_required_env} if pe.dashboard_required_env is not None else {}),
        } if pe is not None else {})
        required_env = tuple(override["required_env"]) if "required_env" in override else (tuple(pe.required_env or ()) if pe is not None else ())
        prefixes = platform_env_prefixes(pid)
        discovered = tuple(sorted({
            name for name, info in env_table.items()
            if info.get("category") == "messaging"
            and name not in MESSAGING_KEYS_PAGE_KEYS
            and not is_setup_hidden_env(name)
            and any(name.startswith(pref) for pref in prefixes)
        }))
        if "env_vars" in override:
            explicit = tuple(k for k in override["env_vars"] if not is_setup_hidden_env(k))
            env_vars = tuple(dict.fromkeys((*explicit, *discovered)))
        elif pe is not None and pe.required_env:
            env_vars = tuple(dict.fromkeys((*tuple(pe.required_env), *discovered)))
        else:
            env_vars = discovered
        entries.append({
            "id": pid,
            "name": override.get("name") or (pe.label if pe else None) or pid.replace("_", " ").title(),
            "description": override.get("description") or ((pe.install_hint or "") if pe else "") or "",
            "docs_url": override.get("docs_url", ""),
            "env_vars": env_vars,
            "env_info": {k: env_table[k] for k in env_vars if k in env_table},
            "required_env": required_env,
        })

    order = {pid: idx for idx, pid in enumerate(PLATFORM_ORDER)}
    entries.sort(key=lambda e: (order.get(e["id"], len(PLATFORM_ORDER)), e["name"].lower()))
    return entries

def env_info_for(key, declared):
    info = declared or OPTIONAL_ENV_VARS.get(key) or ENV_FALLBACKS.get(key) or {}
    is_pw = bool(info.get("password", False))
    return {
        "prompt": info.get("prompt", key),
        "description": info.get("description", ""),
        "help": info.get("help", ""),
        "url": info.get("url"),
        "isPassword": is_pw,
        "isList": (not is_pw) and bool(ALLOWLIST_RE.search(key)),
        "advanced": bool(info.get("advanced", False)),
    }

def platform_enablement(pid, entry, env_disk):
    required = entry["required_env"]
    try:
        gw_cfg = load_gateway_config()
        plat = Platform(pid)
        pc = gw_cfg.platforms.get(plat)
        enabled = bool(pc and pc.enabled)
        configured = bool(pc and gw_cfg._is_platform_connected(plat, pc))
        hc = pc.home_channel.to_dict() if pc and pc.home_channel else None
        return enabled, configured, hc
    except Exception:
        cfg = load_config()
        plat_cfg = (cfg.get("platforms") or {}).get(pid)
        plat_cfg = plat_cfg if isinstance(plat_cfg, dict) else {}
        status = None if required else builtin_platform_status(pid, cfg)
        if status is not None:
            enabled, configured = status
        else:
            configured = bool(required) and all(env_disk.get(k) for k in required)
            raw_en = plat_cfg.get("enabled")
            enabled = False if raw_en is False else bool(raw_en) or configured
        hc = plat_cfg.get("home_channel")
        return enabled, configured, (hc if isinstance(hc, dict) else None)

def build_overview(service_meta):
    home = get_hermes_home()
    env_disk = load_env()
    runtime = read_runtime_status() or {}
    liveness = resolve_gateway_liveness(
        profile_dir=home,
        runtime=runtime,
        pid_probe=get_running_pid_cached,
        runtime_reader=read_runtime_status,
        runtime_pid_probe=get_runtime_status_running_pid,
    )
    gw_running = bool(liveness.running)
    rt_platforms = runtime.get("platforms") if isinstance(runtime.get("platforms"), dict) and gw_running else {}

    catalog = build_catalog()
    platforms = []
    for entry in catalog:
        pid = entry["id"]
        rtp = rt_platforms.get(pid, {}) if isinstance(rt_platforms.get(pid), dict) else {}
        fields = []
        for k in entry["env_vars"]:
            val = (env_disk.get(k) or "").strip()
            info = env_info_for(k, entry["env_info"].get(k))
            fields.append({
                "key": k,
                "required": k in entry["required_env"],
                "isSet": bool(val),
                "redactedValue": redacted_preview(val),
                "value": val if info["isList"] else None,
                **info,
            })
        enabled, configured, hc = platform_enablement(pid, entry, env_disk)
        state = rtp.get("state")
        if not enabled:
            state = "disabled"
        elif not configured:
            state = "not_configured"
        elif gw_running and not state:
            state = "pending_restart"
        elif not gw_running and not state:
            state = "startup_failed" if retained_gateway_state(runtime) == "startup_failed" else "gateway_stopped"
        err_code = rtp.get("error_code")
        err_msg = rtp.get("error_message")
        if state == "startup_failed":
            err_code = err_code or "startup_failed"
            err_msg = err_msg or runtime.get("exit_reason")
        item = {
            "id": pid,
            "name": entry["name"],
            "description": entry["description"],
            "docsUrl": entry["docs_url"],
            "enabled": enabled,
            "configured": configured,
            "state": state,
            "errorCode": err_code,
            "errorMessage": err_msg,
            "updatedAt": rtp.get("updated_at"),
            "homeChannel": hc,
            "envVars": fields,
        }
        if pid == "whatsapp":
            wm = (env_disk.get("WHATSAPP_MODE") or "").strip()
            item["whatsappSetup"] = {
                "mode": wm if wm in {"bot", "self-chat"} else "",
                "allowedUsersSet": bool((env_disk.get("WHATSAPP_ALLOWED_USERS") or "").strip()),
                "homeChannelSet": bool(hc),
            }
        platforms.append(item)

    log_tail = []
    log_file = home / "logs" / "gateway.log"
    if log_file.is_file():
        with contextlib.suppress(Exception):
            log_tail = log_file.read_text(encoding="utf-8", errors="replace").splitlines()[-40:]

    store = PairingStore()
    pending = store.list_pending()
    approved = store.list_approved()

    avail = []
    with contextlib.suppress(Exception):
        avail = [r.to_dict() for r in available_catalog_platforms()]

    uptime = None
    if gw_running and isinstance(runtime.get("started_at"), (int, float)):
        import time
        uptime = max(0, int(time.time() - float(runtime["started_at"])))

    return {
        "installed": True,
        "broken": False,
        "gateway": {
            "running": gw_running,
            "pid": liveness.pid,
            "state": runtime.get("gateway_state") if isinstance(runtime, dict) else None,
            "serviceInstalled": bool(service_meta.get("serviceInstalled")),
            "serviceBackend": service_meta.get("serviceBackend", "none"),
            "uptimeSeconds": uptime,
            "startedAt": str(runtime.get("started_at")) if isinstance(runtime, dict) and runtime.get("started_at") is not None else None,
            "updatedAt": runtime.get("updated_at") if isinstance(runtime, dict) else None,
            "exitReason": runtime.get("exit_reason") if isinstance(runtime, dict) else None,
            "logTail": log_tail,
        },
        "platforms": platforms,
        "availableCatalog": avail,
        "pendingPairings": [
            {
                "platform": p.get("platform", ""),
                "requestId": p.get("request_id") or None,
                "userId": str(p.get("user_id", "")),
                "code": str(p.get("code") or p.get("request_id") or ""),
                "senderName": p.get("user_name") or p.get("sender_name"),
                "createdAt": str(p["created_at"]) if p.get("created_at") is not None else (f"{p['age_minutes']}m ago" if p.get("age_minutes") is not None else ""),
            }
            for p in pending if isinstance(p, dict)
        ],
        "approvedPairings": [
            {
                "platform": a.get("platform", ""),
                "userId": str(a.get("user_id", "")),
                "senderName": a.get("user_name") or a.get("sender_name"),
                "approvedAt": str(a.get("approved_at")) if a.get("approved_at") is not None else None,
            }
            for a in approved if isinstance(a, dict)
        ],
    }

def authz_env_names(pid):
    try:
        from gateway.platform_env import authz_field
        entry = platform_registry.get(pid)
        if entry is not None and getattr(entry, "trusted_inbound", False) is True:
            return "", ""
        return (authz_field(pid, "allowed_users_env", entry) or ""), (authz_field(pid, "allow_all_env", entry) or "")
    except Exception:
        return "", ""

def validate_rules(pid):
    try:
        from gateway.platform_env import bundled_sibling
        entry = platform_registry.get(pid)
        if entry is not None and entry.env_value_rules:
            return dict(entry.env_value_rules)
        card = getattr(bundled_sibling(pid, "dashboard_card"), "DASHBOARD_CARD", None) or {}
        return dict(card.get("env_value_rules") or {})
    except Exception:
        return {}

def main():
    payload = json.load(sys.stdin)
    action = payload.get("action")
    service_meta = payload.get("serviceMeta") or {}

    if action == "overview":
        print(json.dumps({"ok": True, "overview": build_overview(service_meta)}))
        return

    if action == "update":
        pid = payload["platform"]
        catalog = {e["id"]: e for e in build_catalog()}
        entry = catalog.get(pid)
        if not entry:
            print(json.dumps({"ok": False, "error": f"Unknown messaging platform: {pid}", "code": 404}))
            return
        allowed = set(entry["env_vars"])
        rules = validate_rules(pid)
        env_in = payload.get("env") or {}
        clear_in = payload.get("clearEnv") or []
        updates = {}
        for k in clear_in:
            if k not in allowed:
                print(json.dumps({"ok": False, "error": f"{k} is not configurable for {entry['name']}", "code": 400}))
                return
        for k, raw in env_in.items():
            if k not in allowed:
                print(json.dumps({"ok": False, "error": f"{k} is not configurable for {entry['name']}", "code": 400}))
                return
            val = str(raw or "").strip()
            if not val:
                continue
            if is_redacted(val):
                print(json.dumps({"ok": False, "error": f"{k} still holds a masked preview. Leave it unchanged or enter a fresh secret.", "code": 400}))
                return
            rule = rules.get(k)
            if rule and not rule[0](val):
                print(json.dumps({"ok": False, "error": rule[1], "code": 400}))
                return
            updates[k] = val
        for k in clear_in:
            remove_env_value(k)
        for k, val in updates.items():
            save_env_value(k, val)
        if payload.get("enabled") is not None:
            write_platform_config_field(pid, "enabled", bool(payload["enabled"]))
        ov = build_overview(service_meta)
        print(json.dumps({"ok": True, "message": f"{entry['name']} settings saved.", "overview": ov}))
        return

    if action == "test":
        pid = payload["platform"]
        ov = build_overview(service_meta)
        p = next((x for x in ov["platforms"] if x["id"] == pid), None)
        if not p:
            print(json.dumps({"ok": False, "message": f"Unknown platform: {pid}", "code": 404}))
            return
        if not p["enabled"]:
            print(json.dumps({"ok": False, "state": p["state"], "message": f"{p['name']} is disabled. Enable it and restart the gateway."}))
            return
        if not p["configured"]:
            missing = [f["key"] for f in p["envVars"] if f["required"] and not f["isSet"]]
            msg = f"Missing required credentials: {', '.join(missing)}" if missing else "Platform setup is incomplete."
            print(json.dumps({"ok": False, "state": p["state"], "message": msg}))
            return
        if not ov["gateway"]["running"]:
            print(json.dumps({"ok": False, "state": p["state"], "message": f"Gateway is stopped. Start the gateway to connect {p['name']}."}))
            return
        if p["state"] == "connected":
            allowed_env, allow_all_env = authz_env_names(pid)
            if not allowed_env:
                print(json.dumps({"ok": True, "state": p["state"], "message": f"{p['name']} is connected."}))
                return
            env_disk = load_env()
            if (allow_all_env and (env_disk.get(allow_all_env) or "").lower() in ("true", "1", "yes")) or (env_disk.get("GATEWAY_ALLOW_ALL_USERS") or "").lower() in ("true", "1", "yes"):
                print(json.dumps({"ok": True, "state": p["state"], "authPosture": "open", "message": f"{p['name']} is connected (open access is enabled). Restrict via allowlist for better security."}))
                return
            tg_keys = ("TELEGRAM_GROUP_ALLOWED_USERS", "TELEGRAM_GROUP_ALLOWED_CHATS") if pid == "telegram" else ()
            for k in (allowed_env, "GATEWAY_ALLOWED_USERS", *tg_keys):
                val = (env_disk.get(k) or "").strip()
                if val:
                    n = len([x for x in val.split(",") if x.strip()])
                    print(json.dumps({"ok": True, "state": p["state"], "authPosture": "allowlist", "message": f"Connected. {n} allowlisted user{'s' if n != 1 else ''} via {k}."}))
                    return
            store = PairingStore()
            approved = len(store.list_approved(pid))
            pending = len(store.list_pending(pid))
            if approved:
                print(json.dumps({"ok": True, "state": p["state"], "authPosture": "pairing", "message": f"Connected. {approved} paired user{'s' if approved != 1 else ''} authorized."}))
                return
            msg = f"{p['name']} is connected, but no users are authorized yet — set {allowed_env} or approve a pairing code."
            if pending:
                msg += f" ({pending} pending approval)"
            print(json.dumps({"ok": True, "state": p["state"], "authPosture": "deny_all", "message": msg}))
            return
        print(json.dumps({"ok": False, "state": p["state"], "message": p.get("errorMessage") or "Gateway has not reported a connection yet. Restart the gateway if you just edited credentials."}))
        return

    if action == "catalog_install":
        res = install_catalog_platform(payload["name"])
        ok = bool(res.get("ok")) if isinstance(res, dict) else False
        msg = (res.get("reason") or res.get("error") or res.get("message") or ("Platform installed." if ok else "Could not install platform.")) if isinstance(res, dict) else "Could not install platform."
        print(json.dumps({"ok": ok, "message": msg, "overview": build_overview(service_meta)}))
        return

    if action == "pairing_approve":
        pid = payload["platform"]
        code = str(payload.get("code") or "").strip()
        store = PairingStore()
        if hasattr(store, "looks_like_request_id") and store.looks_like_request_id(code):
            res = store.approve_request(pid, code)
        else:
            res = store.approve_code(pid, code)
        if not res or (isinstance(res, dict) and res.get("success") is False):
            msg = (res or {}).get("error") if isinstance(res, dict) else None
            print(json.dumps({"ok": False, "message": msg or "Invalid, expired, or already claimed pairing code.", "code": 400}))
            return
        uid = res.get("user_id", "") if isinstance(res, dict) else ""
        print(json.dumps({"ok": True, "message": f"Approved user {uid} on {pid}.", "overview": build_overview(service_meta)}))
        return

    if action == "pairing_revoke":
        pid = payload["platform"]
        uid = payload["userId"]
        store = PairingStore()
        ok = bool(store.revoke(pid, uid) if hasattr(store, "revoke") else store.revoke_user(pid, uid))
        print(json.dumps({"ok": ok, "message": f"Revoked access for {uid}." if ok else f"User {uid} was not found.", "overview": build_overview(service_meta)}))
        return

    if action == "whatsapp_probe":
        from gateway.platforms.whatsapp_common import resolve_whatsapp_bridge_dir
        from hermes_constants import get_hermes_dir
        bridge_dir = resolve_whatsapp_bridge_dir()
        session_dir = get_hermes_dir("platforms/whatsapp/session", "whatsapp/session")
        creds = session_dir / "creds.json"
        acc_id = acc_name = acc_phone = None
        linked = creds.is_file()
        if linked:
            with contextlib.suppress(Exception):
                raw = json.loads(creds.read_text(encoding="utf-8-sig"))
                for c in (raw.get("me"), raw.get("account"), raw):
                    if isinstance(c, dict):
                        acc_id = acc_id or next((str(c[k]).strip() for k in ("id", "jid", "lid") if c.get(k)), None)
                        acc_name = acc_name or next((str(c[k]).strip() for k in ("name", "verifiedName", "notify", "pushName") if c.get(k)), None)
                if acc_id:
                    digits = re.sub(r"\\D+", "", acc_id.split("@", 1)[0].split(":", 1)[0])
                    acc_phone = digits or None
        print(json.dumps({
            "ok": True,
            "bridgeDir": str(bridge_dir),
            "sessionDir": str(session_dir),
            "linked": linked,
            "accountId": acc_id,
            "accountName": acc_name,
            "accountPhone": acc_phone,
        }))
        return

    if action == "whatsapp_apply":
        mode = payload.get("mode", "bot")
        allowed = ",".join(part.replace(" ", "") for part in str(payload.get("allowedUsers") or "").split(",") if part.strip())
        save_env_value("WHATSAPP_ENABLED", "true")
        save_env_value("WHATSAPP_MODE", mode)
        if allowed:
            save_env_value("WHATSAPP_ALLOWED_USERS", allowed)
            save_env_value("WHATSAPP_DM_POLICY", "allowlist")
        else:
            remove_env_value("WHATSAPP_ALLOWED_USERS")
            save_env_value("WHATSAPP_DM_POLICY", "pairing")
        write_platform_config_field("whatsapp", "enabled", True)
        print(json.dumps({"ok": True, "message": "WhatsApp settings saved.", "overview": build_overview(service_meta)}))
        return

    if action == "qr_svg":
        import qrcode, qrcode.image.svg
        qr = qrcode.QRCode(border=2, box_size=8)
        qr.add_data(payload["qr"])
        qr.make(fit=True)
        img = qr.make_image(image_factory=qrcode.image.svg.SvgPathImage)
        buf = io.BytesIO()
        img.save(buf)
        print(json.dumps({"ok": True, "svg": buf.getvalue().decode("utf-8")}))
        return

main()
`;

interface ServiceMeta {
  serviceInstalled: boolean;
  serviceBackend: HermesGatewayBackend;
}

async function detectGatewayServiceMeta(target: Target): Promise<ServiceMeta> {
  const r = await target.exec(
    [
      `if [ -d /run/systemd/system ]; then`,
      `  echo "systemd:$([ -e /etc/systemd/system/${SERVICE_NAME}.service ] && echo 1 || echo 0)"`,
      `elif command -v rc-service >/dev/null 2>&1 && [ -d /etc/init.d ]; then`,
      `  echo "openrc:$([ -x /etc/init.d/${SERVICE_NAME} ] && echo 1 || echo 0)"`,
      `else`,
      `  echo "process:0"`,
      `fi`,
    ].join('\n'),
    { timeoutMs: 5_000 },
  );
  const [backend, installed] = (r.output.trim().split('\n').at(-1) ?? 'none:0').split(':');
  return {
    serviceBackend: (backend as HermesGatewayBackend) || 'none',
    serviceInstalled: installed === '1',
  };
}

/**
 * Resolves the active Hermes runtime layout (`eff_base`, `eff_home`, `eff_inst`, `use_sandbox`):
 * - Servix-isolated installs keep everything under `base` (`/var/lib/servix/hermes` or `/mnt/user/appdata/servix/hermes`) owned by `servix-hermes`.
 * - Pre-existing host installs (e.g. `~/.hermes/hermes-agent`) use their detected install tree and `HERMES_HOME` cleanly.
 */
function resolveHermesLayoutShell(base: string, home: string): string[] {
  return [
    `hermes_bin=$(command -v hermes 2>/dev/null || true)`,
    `rt=$(hermes --print-runtime-command --module hermes_cli.main 2>/dev/null || true)`,
    `py=$(printf '%s' "$rt" | node -e 'try{const j=JSON.parse(require("fs").readFileSync(0,"utf8"));if(Array.isArray(j)&&j[0])process.stdout.write(j[0])}catch{}')`,
    `inst=$(printf '%s' "$rt" | node -e 'try{const j=JSON.parse(require("fs").readFileSync(0,"utf8"));const s=String(j[3]||"");const i=s.indexOf("sys.path.insert(0,");if(i>=0){const seg=s.slice(i+18).trim();const ch=seg[0];const end=seg.indexOf(ch,1);if(end>1)process.stdout.write(seg.slice(1,end))}}catch{}')`,
    `if grep -qs ${HERMES_RUN_USER} "$hermes_bin" 2>/dev/null || [ -d ${q(`${base}/install`)} ]; then`,
    `  use_sandbox=1`,
    `  eff_base=${q(base)}`,
    `  eff_home=${q(`${base}/home`)}`,
    `  [ -n "$inst" ] || inst=${q(`${base}/install`)}`,
    `else`,
    `  use_sandbox=0`,
    `  eff_base=${q(home)}`,
    `  eff_home=${q(`${home}/.hermes`)}`,
    `  [ -n "$inst" ] || inst=${q(`${home}/.hermes/hermes-agent`)}`,
    `fi`,
  ];
}

/** Runs `HERMES_MESSAGING_PY` inside Hermes's own Python runtime under `servix-hermes`, passing JSON strictly on stdin. */
async function execHermesPy<T>(target: Target, d: RuntimeDetection, home: string, payload: Record<string, unknown>, timeoutMs = 45_000): Promise<T> {
  const base = hermesBaseDir(d.os.family);
  const env = runtimeEnv(d.toolsDir, home);
  const pyB64 = Buffer.from(HERMES_MESSAGING_PY, 'utf8').toString('base64');
  const script = [
    `set -eu`,
    `command -v hermes >/dev/null 2>&1 || { echo '{"ok":false,"error":"Hermes Agent is not installed","code":422}'; exit 0; }`,
    ...resolveHermesLayoutShell(base, home),
    `[ -n "$py" ] || { echo '{"ok":false,"error":"Hermes Python runtime is unavailable","code":500}'; exit 0; }`,
    `tmp=$(mktemp /tmp/servix-hermes-msg.XXXXXX.py)`,
    `trap 'rm -f "$tmp"' EXIT`,
    `printf '%s' ${q(pyB64)} | base64 -d > "$tmp"`,
    `chmod 644 "$tmp"`,
    `run_py="import os,sys; os.environ.pop('PYTHONHOME',None); os.environ.pop('PYTHONPATH',None); os.environ.pop('VIRTUAL_ENV',None); sys.path.insert(0,sys.argv[1]); sys._hermes_pin_default_home=True; import hermes_bootstrap; os.environ['HERMES_HOME']=sys.argv[2]; exec(compile(open(sys.argv[3],'r',encoding='utf-8').read(),sys.argv[3],'exec'),{'__name__':'__main__'})"`,
    `gw_path="$eff_base/.local/bin:${d.toolsDir}/node/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"`,
    `if [ "$use_sandbox" = 1 ] && [ "$(id -u)" = 0 ] && id -u ${HERMES_RUN_USER} >/dev/null 2>&1; then`,
    `  if command -v setpriv >/dev/null 2>&1; then`,
    `    exec env HOME="$eff_base" HERMES_HOME="$eff_home" HERMES_INSTALL_DIR="$inst" UV_NO_CONFIG=1 PATH="$gw_path" setpriv --reuid=${HERMES_RUN_USER} --regid=${HERMES_RUN_USER} --init-groups -- "$py" -I -c "$run_py" "$inst" "$eff_home" "$tmp"`,
    `  elif command -v runuser >/dev/null 2>&1; then`,
    `    exec env HOME="$eff_base" HERMES_HOME="$eff_home" HERMES_INSTALL_DIR="$inst" UV_NO_CONFIG=1 PATH="$gw_path" runuser -u ${HERMES_RUN_USER} -- "$py" -I -c "$run_py" "$inst" "$eff_home" "$tmp"`,
    `  fi`,
    `fi`,
    `exec env HOME="$eff_base" HERMES_HOME="$eff_home" HERMES_INSTALL_DIR="$inst" UV_NO_CONFIG=1 PATH="$gw_path" "$py" -I -c "$run_py" "$inst" "$eff_home" "$tmp"`,
  ].join('\n');

  const r = await target.exec(script, {
    env,
    input: Buffer.from(JSON.stringify(payload), 'utf8'),
    timeoutMs,
  });

  const last = r.output.trim().split('\n').at(-1) ?? '';
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(last) as Record<string, unknown>;
  } catch {
    throw new AgentError(500, 'HERMES_MESSAGING_FAILED', last.slice(0, 300) || r.output.trim().slice(-300) || 'Failed to query Hermes messaging');
  }
  if (parsed.ok === false && typeof parsed.code === 'number') {
    throw new AgentError(parsed.code, 'HERMES_MESSAGING_ERROR', String(parsed.error ?? parsed.message ?? 'Hermes messaging error'));
  }
  return parsed as T;
}

export async function getHermesMessaging(target: Target, d: RuntimeDetection, home: string): Promise<HermesMessagingOverview> {
  const check = await target.exec('command -v hermes >/dev/null 2>&1 && hermes --version >/dev/null 2>&1', { env: runtimeEnv(d.toolsDir, home), timeoutMs: 15_000 });
  const serviceMeta = await detectGatewayServiceMeta(target);
  if (check.code !== 0) {
    const installedCheck = await target.exec('command -v hermes >/dev/null 2>&1', { env: runtimeEnv(d.toolsDir, home), timeoutMs: 10_000 });
    return {
      installed: installedCheck.code === 0,
      broken: installedCheck.code === 0,
      gateway: {
        running: false,
        pid: null,
        state: null,
        serviceInstalled: serviceMeta.serviceInstalled,
        serviceBackend: serviceMeta.serviceBackend,
        uptimeSeconds: null,
        startedAt: null,
        updatedAt: null,
        exitReason: null,
        logTail: [],
      },
      platforms: [],
      availableCatalog: [],
      pendingPairings: [],
      approvedPairings: [],
    };
  }
  const res = await execHermesPy<{ overview: HermesMessagingOverview }>(target, d, home, { action: 'overview', serviceMeta });
  return res.overview;
}

export async function updateHermesPlatform(
  target: Target,
  d: RuntimeDetection,
  home: string,
  platformId: string,
  input: UpdateHermesPlatformInput,
): Promise<HermesMessagingOverview> {
  if (!SAFE_SLUG.test(platformId)) throw new AgentError(400, 'INVALID_INPUT', 'Invalid platform identifier');
  const serviceMeta = await detectGatewayServiceMeta(target);
  const res = await execHermesPy<{ overview: HermesMessagingOverview }>(target, d, home, {
    action: 'update',
    platform: platformId,
    enabled: input.enabled,
    env: input.env,
    clearEnv: input.clearEnv,
    serviceMeta,
  });
  if (input.autoRestart) {
    const { gateway } = res.overview;
    if (gateway.running) return controlHermesGateway(target, d, home, 'restart');
  }
  return res.overview;
}

export async function testHermesPlatform(target: Target, d: RuntimeDetection, home: string, platformId: string): Promise<HermesMessagingActionResult> {
  if (!SAFE_SLUG.test(platformId)) throw new AgentError(400, 'INVALID_INPUT', 'Invalid platform identifier');
  const serviceMeta = await detectGatewayServiceMeta(target);
  return execHermesPy<HermesMessagingActionResult>(target, d, home, {
    action: 'test',
    platform: platformId,
    serviceMeta,
  });
}

export async function installHermesCatalogPlatform(target: Target, d: RuntimeDetection, home: string, name: string): Promise<HermesMessagingActionResult> {
  if (!SAFE_SLUG.test(name)) throw new AgentError(400, 'INVALID_INPUT', 'Invalid catalog platform name');
  const serviceMeta = await detectGatewayServiceMeta(target);
  return execHermesPy<HermesMessagingActionResult>(target, d, home, {
    action: 'catalog_install',
    name,
    serviceMeta,
  }, 180_000);
}

export async function approveHermesPairing(target: Target, d: RuntimeDetection, home: string, input: ApproveHermesPairingInput): Promise<HermesMessagingActionResult> {
  const serviceMeta = await detectGatewayServiceMeta(target);
  return execHermesPy<HermesMessagingActionResult>(target, d, home, {
    action: 'pairing_approve',
    platform: input.platform,
    code: input.code,
    serviceMeta,
  });
}

export async function revokeHermesPairing(target: Target, d: RuntimeDetection, home: string, input: RevokeHermesPairingInput): Promise<HermesMessagingActionResult> {
  const serviceMeta = await detectGatewayServiceMeta(target);
  return execHermesPy<HermesMessagingActionResult>(target, d, home, {
    action: 'pairing_revoke',
    platform: input.platform,
    userId: input.userId,
    serviceMeta,
  });
}

/**
 * Starts, stops, or restarts the Hermes messaging gateway isolated under `servix-hermes`.
 * Installs a dedicated `servix-hermes-gateway` service on systemd/OpenRC hosts so the gateway survives
 * reboots; falls back cleanly to a detached `servix-hermes` process on Unraid / containers.
 */
export async function controlHermesGateway(
  target: Target,
  d: RuntimeDetection,
  home: string,
  action: 'start' | 'stop' | 'restart',
): Promise<HermesMessagingOverview> {
  const base = hermesBaseDir(d.os.family);
  const env = runtimeEnv(d.toolsDir, home);

  const script = [
    `set -eu`,
    `command -v hermes >/dev/null 2>&1 || { echo "Hermes Agent is not installed"; exit 1; }`,
    ...resolveHermesLayoutShell(base, home),
    `bin="$hermes_bin"`,
    `[ "$use_sandbox" = 1 ] && [ -x "$eff_base/.local/bin/hermes" ] && bin="$eff_base/.local/bin/hermes"`,
    `gw_path="$eff_base/.local/bin:${d.toolsDir}/node/bin:/opt/servix/node/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"`,
    `mkdir -p "$eff_home/logs"`,
    `chmod 700 "$eff_home"`,
    `run_user="root"`,
    `if [ "$use_sandbox" = 1 ] && [ "$(id -u)" = 0 ] && id -u ${HERMES_RUN_USER} >/dev/null 2>&1; then`,
    `  run_user=${HERMES_RUN_USER}`,
    `  chown -R ${HERMES_RUN_USER} "$eff_home/logs"`,
    `fi`,
    `if [ -d /run/systemd/system ]; then`,
    `  if [ ${q(action)} != "stop" ]; then`,
    `    cat > /etc/systemd/system/${SERVICE_NAME}.service <<UNIT`,
    `[Unit]`,
    `Description=Hermes Messaging Gateway (Servix)`,
    `After=network-online.target`,
    `Wants=network-online.target`,
    ``,
    `[Service]`,
    `Type=simple`,
    `User=$run_user`,
    `WorkingDirectory=$eff_base`,
    `Environment="HOME=$eff_base"`,
    `Environment="HERMES_HOME=$eff_home"`,
    `Environment="HERMES_INSTALL_DIR=$inst"`,
    `Environment="UV_NO_CONFIG=1"`,
    `Environment="PATH=$gw_path"`,
    `ExecStart=$bin gateway run --replace`,
    `Restart=always`,
    `RestartSec=5`,
    ``,
    `[Install]`,
    `WantedBy=multi-user.target`,
    `UNIT`,
    `    systemctl daemon-reload`,
    `    systemctl enable ${SERVICE_NAME}.service >/dev/null 2>&1 || true`,
    `    systemctl ${action === 'restart' ? 'restart' : 'start'} ${SERVICE_NAME}.service`,
    `  else`,
    `    systemctl stop ${SERVICE_NAME}.service >/dev/null 2>&1 || true`,
    `    hermes gateway stop >/dev/null 2>&1 || true`,
    `  fi`,
    `elif command -v rc-service >/dev/null 2>&1 && [ -d /etc/init.d ]; then`,
    `  if [ ${q(action)} != "stop" ]; then`,
    `    cat > /etc/init.d/${SERVICE_NAME} <<UNIT`,
    `#!/sbin/openrc-run`,
    `description="Hermes Messaging Gateway (Servix)"`,
    `supervisor=supervise-daemon`,
    `command_user="$run_user"`,
    `command="$bin"`,
    `command_args="gateway run --replace"`,
    `export HOME="$eff_base"`,
    `export HERMES_HOME="$eff_home"`,
    `export HERMES_INSTALL_DIR="$inst"`,
    `export UV_NO_CONFIG=1`,
    `export PATH="$gw_path"`,
    `depend() { need net; }`,
    `UNIT`,
    `    chmod +x /etc/init.d/${SERVICE_NAME}`,
    `    rc-update add ${SERVICE_NAME} default >/dev/null 2>&1 || true`,
    `    rc-service ${SERVICE_NAME} ${action === 'restart' ? 'restart' : 'start'}`,
    `  else`,
    `    rc-service ${SERVICE_NAME} stop >/dev/null 2>&1 || true`,
    `    hermes gateway stop >/dev/null 2>&1 || true`,
    `  fi`,
    `else`,
    `  if [ ${q(action)} = "stop" ] || [ ${q(action)} = "restart" ]; then`,
    `    hermes gateway stop >/dev/null 2>&1 || true`,
    `    pidfile="$eff_home/gateway.pid"`,
    `    if [ -f "$pidfile" ]; then`,
    `      gpid=$(node -e 'try{const t=require("fs").readFileSync(process.argv[1],"utf8");try{console.log(JSON.parse(t).pid||"")}catch{console.log(parseInt(t,10)||"")}}catch{}' "$pidfile")`,
    `      [ -n "$gpid" ] && kill "$gpid" 2>/dev/null || true`,
    `    fi`,
    `    sleep 1`,
    `  fi`,
    `  if [ ${q(action)} = "start" ] || [ ${q(action)} = "restart" ]; then`,
    `    if [ "$run_user" != "root" ] && command -v setpriv >/dev/null 2>&1; then`,
    `      setsid setpriv --reuid=${HERMES_RUN_USER} --regid=${HERMES_RUN_USER} --init-groups -- sh -c 'exec env HOME="$1" HERMES_HOME="$2" HERMES_INSTALL_DIR="$3" UV_NO_CONFIG=1 PATH="$4" "$5" gateway run --replace >> "$2/logs/gateway.log" 2>&1 < /dev/null' _ "$eff_base" "$eff_home" "$inst" "$gw_path" "$bin" >/dev/null 2>&1 &`,
    `    elif [ "$run_user" != "root" ] && command -v runuser >/dev/null 2>&1; then`,
    `      setsid runuser -u ${HERMES_RUN_USER} -- sh -c 'exec env HOME="$1" HERMES_HOME="$2" HERMES_INSTALL_DIR="$3" UV_NO_CONFIG=1 PATH="$4" "$5" gateway run --replace >> "$2/logs/gateway.log" 2>&1 < /dev/null' _ "$eff_base" "$eff_home" "$inst" "$gw_path" "$bin" >/dev/null 2>&1 &`,
    `    else`,
    `      setsid sh -c 'exec env HOME="$1" HERMES_HOME="$2" HERMES_INSTALL_DIR="$3" UV_NO_CONFIG=1 PATH="$4" "$5" gateway run --replace >> "$2/logs/gateway.log" 2>&1 < /dev/null' _ "$eff_base" "$eff_home" "$inst" "$gw_path" "$bin" >/dev/null 2>&1 &`,
    `    fi`,
    `  fi`,
    `fi`,
    `sleep 2`,
  ].join('\n');

  const r = await target.exec(script, { env, timeoutMs: 45_000 });
  if (r.code !== 0) {
    throw new AgentError(500, 'HERMES_GATEWAY_CONTROL_FAILED', r.output.trim().split('\n').at(-1)?.slice(0, 300) || `Failed to ${action} Hermes gateway`);
  }
  return getHermesMessaging(target, d, home);
}

/** Shell snippet used by Hermes uninstall to cleanly tear down any Servix-managed gateway daemon. */
export function stopAndRemoveHermesGatewayShell(hermesBase: string): string {
  return [
    `if [ -d /run/systemd/system ] && [ -e /etc/systemd/system/${SERVICE_NAME}.service ]; then`,
    `  systemctl disable --now ${SERVICE_NAME}.service >/dev/null 2>&1 || true`,
    `  rm -f /etc/systemd/system/${SERVICE_NAME}.service`,
    `  systemctl daemon-reload >/dev/null 2>&1 || true`,
    `elif command -v rc-service >/dev/null 2>&1 && [ -e /etc/init.d/${SERVICE_NAME} ]; then`,
    `  rc-service ${SERVICE_NAME} stop >/dev/null 2>&1 || true`,
    `  rc-update del ${SERVICE_NAME} default >/dev/null 2>&1 || true`,
    `  rm -f /etc/init.d/${SERVICE_NAME}`,
    `fi`,
    `hermes gateway stop >/dev/null 2>&1 || true`,
    `pidfile=${q(`${hermesBase}/home/gateway.pid`)}`,
    `if [ -f "$pidfile" ]; then`,
    `  gpid=$(node -e 'try{const t=require("fs").readFileSync(process.argv[1],"utf8");try{console.log(JSON.parse(t).pid||"")}catch{console.log(parseInt(t,10)||"")}}catch{}' "$pidfile")`,
    `  [ -n "$gpid" ] && kill "$gpid" 2>/dev/null || true`,
    `fi`,
  ].join('\n');
}

function pruneWhatsAppSessions(): void {
  const now = Date.now();
  for (const [id, rec] of waSessions) {
    if (rec.expiresAtMs + 300_000 <= now && !rec.active) waSessions.delete(id);
  }
}

function waPayload(s: WhatsAppSessionState): HermesWhatsAppOnboardingStatus {
  return {
    pairingId: s.pairingId,
    status: s.status,
    qrPayload: s.qrPayload,
    qrSvg: s.qrSvg,
    expiresAt: s.expiresAt,
    mode: s.mode,
    allowedUsers: s.allowedUsers,
    accountId: s.accountId,
    accountName: s.accountName,
    accountPhone: s.accountPhone,
    error: s.error,
  };
}

export async function startWhatsAppOnboarding(
  target: Target,
  d: RuntimeDetection,
  home: string,
  input: StartHermesWhatsAppInput,
): Promise<HermesWhatsAppOnboardingStatus> {
  pruneWhatsAppSessions();
  for (const existing of waSessions.values()) {
    if (existing.active) {
      existing.active = false;
      existing.status = 'cancelled';
      await target.exec(`kill $(cat ${q(`/tmp/servix-wa-${existing.pairingId}.pid`)} 2>/dev/null) 2>/dev/null || true; rm -f ${q(`/tmp/servix-wa-${existing.pairingId}.pid`)}`, { timeoutMs: 5_000 }).catch(() => undefined);
    }
  }

  const probe = await execHermesPy<{
    bridgeDir: string;
    sessionDir: string;
    linked: boolean;
    accountId: string | null;
    accountName: string | null;
    accountPhone: string | null;
  }>(target, d, home, { action: 'whatsapp_probe' });

  const pairingId = randomUUID();
  const base = hermesBaseDir(d.os.family);
  const expiresAtMs = Date.now() + WA_TTL_MS;
  const session: WhatsAppSessionState = {
    pairingId,
    base,
    home,
    mode: input.mode,
    allowedUsers: input.allowedUsers.replace(/\s+/g, ''),
    status: probe.linked && !input.resetSession ? 'connected' : 'starting',
    qrPayload: null,
    qrSvg: null,
    expiresAt: new Date(expiresAtMs).toISOString(),
    expiresAtMs,
    accountId: probe.linked && !input.resetSession ? probe.accountId : null,
    accountName: probe.linked && !input.resetSession ? probe.accountName : null,
    accountPhone: probe.linked && !input.resetSession ? probe.accountPhone : null,
    error: null,
    active: !(probe.linked && !input.resetSession),
  };
  waSessions.set(pairingId, session);

  if (session.status === 'connected') return waPayload(session);

  const env = runtimeEnv(d.toolsDir, home);
  const gwPath = `${d.toolsDir}/node/bin:/opt/servix/node/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin`;
  const pidFile = `/tmp/servix-wa-${pairingId}.pid`;
  const bridgeScript = [
    `set -eu`,
    ...resolveHermesLayoutShell(base, home),
    `bdir=${q(probe.bridgeDir)}`,
    `sdir=${q(probe.sessionDir)}`,
    `[ -f "$bdir/bridge.js" ] || { echo '{"event":"error","error":"WhatsApp bridge script not found."}'; exit 1; }`,
    ...(input.resetSession ? [`rm -rf "$sdir"`] : []),
    `mkdir -p "$sdir"`,
    `chmod 700 "$sdir"`,
    `if [ "$use_sandbox" = 1 ] && [ "$(id -u)" = 0 ] && id -u ${HERMES_RUN_USER} >/dev/null 2>&1; then chown -R ${HERMES_RUN_USER} "$sdir" "$bdir"; fi`,
    `export PATH=${q(gwPath)}`,
    `if [ ! -d "$bdir/node_modules" ]; then`,
    `  echo '{"event":"installing"}'`,
    `  (cd "$bdir" && npm install --silent >/dev/null 2>&1)`,
    `fi`,
    `run_bridge="env HOME=\\"$eff_base\\" PATH=${q(gwPath)} WHATSAPP_MODE=${q(input.mode)} WHATSAPP_DM_POLICY=pairing node ${q(`${probe.bridgeDir}/bridge.js`)} --pair-only --pair-json --session ${q(probe.sessionDir)}"`,
    `if [ "$use_sandbox" = 1 ] && [ "$(id -u)" = 0 ] && id -u ${HERMES_RUN_USER} >/dev/null 2>&1 && command -v setpriv >/dev/null 2>&1; then`,
    `  setpriv --reuid=${HERMES_RUN_USER} --regid=${HERMES_RUN_USER} --init-groups -- sh -c "echo \\$\\$ > ${q(pidFile)}; exec $run_bridge"`,
    `else`,
    `  sh -c "echo \\$\\$ > ${q(pidFile)}; exec $run_bridge"`,
    `fi`,
  ].join('\n');

  let lineBuf = '';
  void target
    .exec(bridgeScript, {
      env,
      timeoutMs: WA_TTL_MS,
      onOutput: (chunk) => {
        lineBuf += chunk;
        const lines = lineBuf.split('\n');
        lineBuf = lines.pop() ?? '';
        for (const raw of lines) {
          const line = raw.trim();
          if (!line.startsWith('{')) continue;
          try {
            const ev = JSON.parse(line) as Record<string, unknown>;
            if (ev.event === 'installing') session.status = 'installing';
            else if (ev.event === 'qr' && typeof ev.qr === 'string' && ev.qr) {
              session.qrPayload = ev.qr;
              session.status = 'waiting';
              session.error = null;
              void execHermesPy<{ svg: string }>(target, d, home, { action: 'qr_svg', qr: ev.qr }, 10_000)
                .then((res) => {
                  if (session.qrPayload === ev.qr && res.svg) session.qrSvg = res.svg;
                })
                .catch(() => undefined);
            } else if (ev.event === 'connected') {
              const user = (ev.user ?? {}) as Record<string, unknown>;
              const accId = typeof user.id === 'string' ? user.id.trim() : null;
              session.accountId = accId || null;
              session.accountName = typeof user.name === 'string' ? user.name.trim() || null : null;
              session.accountPhone = accId ? accId.split('@')[0]!.split(':')[0]!.replace(/\D+/g, '') || null : null;
              session.status = 'connected';
              session.active = false;
              session.error = null;
            } else if (ev.event === 'error') {
              session.status = 'error';
              session.active = false;
              session.error = typeof ev.error === 'string' ? ev.error : 'WhatsApp pairing failed.';
            }
          } catch {
            // ignore non-JSON log lines
          }
        }
      },
    })
    .then((res) => {
      session.active = false;
      if (session.status !== 'connected' && session.status !== 'cancelled' && session.status !== 'error') {
        session.status = res.code === 124 ? 'expired' : 'error';
        session.error = res.code === 124 ? 'WhatsApp QR pairing timed out. Start a new setup.' : 'WhatsApp pairing stopped before linking.';
      }
      return target.exec(`rm -f ${q(pidFile)}`, { timeoutMs: 5_000 }).catch(() => undefined);
    });

  return waPayload(session);
}

export async function getWhatsAppOnboardingStatus(pairingId: string): Promise<HermesWhatsAppOnboardingStatus> {
  pruneWhatsAppSessions();
  const session = waSessions.get(pairingId);
  if (!session) throw new AgentError(404, 'WHATSAPP_SESSION_NOT_FOUND', 'WhatsApp pairing session was not found. Start a new setup.');
  if (Date.now() > session.expiresAtMs && session.status !== 'connected') {
    session.status = 'expired';
    session.error = 'WhatsApp QR setup expired. Start a new setup.';
    session.active = false;
  }
  return waPayload(session);
}

export async function applyWhatsAppOnboarding(
  target: Target,
  d: RuntimeDetection,
  home: string,
  pairingId: string,
  input: ApplyHermesWhatsAppInput,
): Promise<HermesMessagingOverview> {
  const session = waSessions.get(pairingId);
  if (!session) throw new AgentError(404, 'WHATSAPP_SESSION_NOT_FOUND', 'WhatsApp pairing session was not found.');
  const serviceMeta = await detectGatewayServiceMeta(target);
  const res = await execHermesPy<{ overview: HermesMessagingOverview }>(target, d, home, {
    action: 'whatsapp_apply',
    mode: input.mode,
    allowedUsers: input.allowedUsers,
    serviceMeta,
  });
  waSessions.delete(pairingId);
  if (input.autoStartGateway) {
    return controlHermesGateway(target, d, home, res.overview.gateway.running ? 'restart' : 'start');
  }
  return res.overview;
}

export async function cancelWhatsAppOnboarding(target: Target, pairingId: string): Promise<{ ok: boolean }> {
  const session = waSessions.get(pairingId);
  if (!session) return { ok: true };
  session.status = 'cancelled';
  session.active = false;
  await target.exec(`kill $(cat ${q(`/tmp/servix-wa-${pairingId}.pid`)} 2>/dev/null) 2>/dev/null || true; rm -f ${q(`/tmp/servix-wa-${pairingId}.pid`)}`, { timeoutMs: 5_000 }).catch(() => undefined);
  return { ok: true };
}
