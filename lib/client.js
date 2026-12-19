/*
 * dsh-ollama-local — browser client (no build step).
 *
 * The DSH client plugin host loads this file and invokes the factory with its
 * own `require`. Only `react` and browser primitives are used here.
 */
window.__ModuleLoader__.load({
  id: "dsh-ollama-local",
  factory: (require) => {
    const module = { exports: {} };
    const React = require("react");
    const {
      createElement: h,
      useState,
      useEffect,
      useRef,
      useMemo,
      useCallback,
    } = React;

    const API = "api/ollama-local";
    const CSS = `
.ol-root{--ol-accent:var(--dsw-alias-brand-primary,#2563eb);--ol-accent-2:#0f766e;--ol-bg:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.08));--ol-surface:var(--dsw-alias-bg-layer-1,#ffffff);--ol-soft:rgba(127,127,127,.10);--ol-soft-2:rgba(127,127,127,.17);--ol-line:var(--dsw-alias-border-l2,rgba(127,127,127,.28));--ol-line-soft:var(--dsw-alias-border-l1,rgba(127,127,127,.14));--ol-text:var(--dsw-alias-label-primary,#1f2328);--ol-muted:var(--dsw-alias-label-secondary,#667085);--ol-faint:var(--dsw-alias-label-tertiary,#8a94a6);--ol-ok:var(--dsw-alias-state-success-primary,#16a34a);--ol-warn:var(--dsw-alias-state-warning-primary,#d97706);--ol-err:var(--dsw-alias-state-error-primary,#dc2626);--ol-mono:ui-monospace,"Cascadia Code","SFMono-Regular",Consolas,monospace;display:flex;flex-direction:column;gap:14px;width:100%;max-width:1120px;margin:0 auto;box-sizing:border-box;color:var(--ol-text);font-size:14px;line-height:1.5;text-align:left}
.ol-root *,.ol-root *::before,.ol-root *::after{box-sizing:border-box}
.ol-root button,.ol-root input,.ol-root select,.ol-root textarea{font-family:inherit}
.ol-root button:focus-visible,.ol-root input:focus-visible,.ol-root select:focus-visible,.ol-root textarea:focus-visible,.ol-root [tabindex]:focus-visible{outline:2px solid var(--ol-accent);outline-offset:2px}
.ol-root [hidden]{display:none!important}
.ol-hero{position:relative;display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;padding:18px 20px;border:1px solid var(--ol-line-soft);border-radius:16px;background:radial-gradient(120% 180% at 0% 0%,rgba(37,99,235,.11),transparent 55%),var(--ol-surface);overflow:hidden}
.ol-hero-brand{display:flex;align-items:center;gap:13px;min-width:0}
.ol-logo{width:46px;height:46px;flex:0 0 46px;border-radius:13px;display:grid;place-items:center;color:#fff;background:linear-gradient(135deg,#0f766e 0%,#155e75 45%,#2563eb 100%);box-shadow:0 5px 14px rgba(15,118,110,.28)}
.ol-hero h1{margin:0;font-size:23px;line-height:1.25;font-weight:680;letter-spacing:-.02em}
.ol-hero p{margin:3px 0 0;font-size:13px;color:var(--ol-muted)}
.ol-status-box{display:flex;align-items:center;gap:12px;min-width:0}
.ol-status-pill{display:flex;align-items:center;gap:8px;padding:7px 11px;border-radius:10px;background:var(--ol-bg);border:1px solid var(--ol-line-soft);font-size:13px;font-weight:600;white-space:nowrap}
.ol-dot{width:8px;height:8px;border-radius:50%;background:var(--ol-faint);flex:0 0 auto}
.ol-dot.ok{background:var(--ol-ok);box-shadow:0 0 0 3px rgba(22,163,74,.14)}
.ol-dot.busy{background:var(--ol-warn);animation:ol-pulse 1.2s ease-in-out infinite}
.ol-dot.err{background:var(--ol-err)}
.ol-status-meta{font-size:12px;color:var(--ol-muted);min-width:0;max-width:230px}
.ol-status-meta b{display:block;color:var(--ol-text);font-weight:600;font-size:12px}
.ol-status-meta code{font-family:var(--ol-mono);font-size:11.5px;word-break:break-all}
.ol-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:34px;padding:0 13px;border:1px solid var(--ol-line);border-radius:9px;background:var(--ol-surface);color:var(--ol-text);font-size:13px;font-weight:560;line-height:1;cursor:pointer;white-space:nowrap;transition:background .15s,border-color .15s,transform .08s,opacity .15s;text-decoration:none}
.ol-btn:hover{background:var(--ol-soft)}
.ol-btn:active{transform:translateY(1px)}
.ol-btn[disabled]{opacity:.45;cursor:not-allowed;transform:none}
.ol-btn.primary{background:var(--ol-accent);border-color:transparent;color:#fff}
.ol-btn.primary:hover{filter:brightness(1.07);background:var(--ol-accent)}
.ol-btn.teal{background:linear-gradient(135deg,#0f766e,#0d6e92);border-color:transparent;color:#fff}
.ol-btn.teal:hover{filter:brightness(1.08);background:linear-gradient(135deg,#0f766e,#0d6e92)}
.ol-btn.danger{color:var(--ol-err);border-color:rgba(220,38,38,.35);background:rgba(220,38,38,.06)}
.ol-btn.danger:hover{background:rgba(220,38,38,.12)}
.ol-btn.ghost{border-color:transparent;background:transparent}
.ol-btn.ghost:hover{background:var(--ol-soft)}
.ol-btn.sm{height:28px;padding:0 9px;font-size:12px;border-radius:8px;gap:5px}
.ol-btn.icon{width:34px;padding:0}
.ol-btn.icon.sm{width:28px}
.ol-spin{animation:ol-spin .8s linear infinite}
.ol-tabs{display:flex;gap:4px;padding:4px;border:1px solid var(--ol-line-soft);border-radius:12px;background:var(--ol-bg);align-self:flex-start;max-width:100%;overflow-x:auto}
.ol-tab{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 14px;border:1px solid transparent;border-radius:9px;background:transparent;color:var(--ol-muted);font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap;transition:background .15s,color .15s}
.ol-tab:hover{color:var(--ol-text);background:var(--ol-soft)}
.ol-tab[aria-selected="true"]{color:var(--ol-text);background:var(--ol-surface);border-color:var(--ol-line-soft);box-shadow:0 1px 3px rgba(0,0,0,.08)}
.ol-tab[aria-selected="true"] svg{color:var(--ol-accent)}
.ol-count{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--ol-soft);font-size:11px;font-weight:650;color:var(--ol-muted)}
.ol-toast{display:flex;align-items:flex-start;gap:8px;padding:9px 12px;border-radius:10px;border:1px solid var(--ol-line-soft);font-size:13px;animation:ol-fade .18s ease-out;background:var(--ol-surface)}
.ol-toast.ok{border-color:rgba(22,163,74,.35);background:rgba(22,163,74,.09);color:var(--ol-ok)}
.ol-toast.error{border-color:rgba(220,38,38,.38);background:rgba(220,38,38,.09);color:var(--ol-err)}
.ol-toast.warn{border-color:rgba(217,119,6,.4);background:rgba(217,119,6,.1);color:var(--ol-warn)}
.ol-toast.info{border-color:var(--ol-line);color:var(--ol-text)}
.ol-toast span{flex:1;min-width:0;color:var(--ol-text)}
.ol-toast.ok span{color:var(--ol-text)}
.ol-loading{display:flex;align-items:center;justify-content:center;gap:10px;min-height:260px;color:var(--ol-muted);font-size:13px}
.ol-banner{display:flex;gap:9px;align-items:flex-start;padding:10px 12px;border-radius:10px;font-size:13px;border:1px solid var(--ol-line-soft);background:var(--ol-bg)}
.ol-banner.warn{border-color:rgba(217,119,6,.35);background:rgba(217,119,6,.08)}
.ol-banner.error{border-color:rgba(220,38,38,.35);background:rgba(220,38,38,.07)}
.ol-banner.ok{border-color:rgba(22,163,74,.35);background:rgba(22,163,74,.07)}
.ol-banner svg{flex:0 0 auto;margin-top:2px}
.ol-card{background:var(--ol-surface);border:1px solid var(--ol-line-soft);border-radius:14px;padding:18px}
.ol-card + .ol-card{margin-top:12px}
.ol-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:4px}
.ol-card-title{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:660;margin:0}
.ol-card-title svg{color:var(--ol-accent)}
.ol-card-desc{margin:4px 0 0;font-size:12.5px;color:var(--ol-muted);line-height:1.6}
.ol-tag{display:inline-flex;align-items:center;gap:4px;height:21px;padding:0 7px;border-radius:6px;font-size:11px;font-weight:580;line-height:1;white-space:nowrap;background:var(--ol-soft);color:var(--ol-muted)}
.ol-tag.ok{background:rgba(22,163,74,.12);color:var(--ol-ok)}
.ol-tag.accent{background:rgba(37,99,235,.11);color:var(--ol-accent)}
.ol-tag.warn{background:rgba(217,119,6,.12);color:var(--ol-warn)}
.ol-tag.err{background:rgba(220,38,38,.1);color:var(--ol-err)}
.ol-chat{display:grid;grid-template-columns:232px minmax(0,1fr);gap:14px;align-items:stretch}
.ol-model-rail{display:flex;flex-direction:column;gap:9px;min-width:0;min-height:0}
.ol-rail-head{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:0 2px}
.ol-rail-title{font-size:12px;font-weight:650;color:var(--ol-muted);letter-spacing:.02em}
.ol-model-list{display:flex;flex-direction:column;gap:5px;max-height:278px;overflow-y:auto;padding:1px;min-height:38px}
.ol-model-item{appearance:none;display:flex;align-items:flex-start;gap:8px;width:100%;padding:9px 10px;border:1px solid transparent;border-radius:10px;background:transparent;color:var(--ol-text);text-align:left;cursor:pointer;min-width:0;transition:background .14s,border-color .14s}
.ol-model-item:hover{background:var(--ol-soft)}
.ol-model-item[aria-selected="true"]{background:rgba(37,99,235,.09);border-color:rgba(37,99,235,.30)}
.ol-model-item[disabled]{cursor:not-allowed;opacity:.6}
.ol-model-item .ol-dot{margin-top:5px}
.ol-model-text{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}
.ol-model-name{font-size:12.5px;font-weight:620;line-height:1.35;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:block}
.ol-model-sub{font-size:11px;color:var(--ol-muted);line-height:1.35;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ol-mini-tags{display:flex;gap:4px;flex-wrap:wrap;margin-top:2px}
.ol-mini-tags .ol-tag{height:18px;font-size:10px;padding:0 5px}
.ol-rail-note{padding:12px;border:1px dashed var(--ol-line);border-radius:11px;font-size:12px;color:var(--ol-muted);line-height:1.6;display:flex;flex-direction:column;gap:8px;align-items:flex-start;background:var(--ol-bg)}
.ol-model-info{margin-top:auto;padding:11px 12px;border:1px solid var(--ol-line-soft);border-radius:12px;background:var(--ol-surface);font-size:12px;display:flex;flex-direction:column;gap:7px;min-width:0}
.ol-model-info-title{font-weight:650;font-size:12px;overflow-wrap:anywhere;line-height:1.45}
.ol-kv{display:flex;justify-content:space-between;gap:10px;font-size:11.5px;color:var(--ol-muted)}
.ol-kv b{font-weight:520;color:var(--ol-text);text-align:right;overflow-wrap:anywhere;min-width:0}
.ol-skel{height:34px;border-radius:9px;background:linear-gradient(90deg,var(--ol-soft) 25%,var(--ol-soft-2) 50%,var(--ol-soft) 75%);background-size:200% 100%;animation:ol-shine 1.4s linear infinite}
.ol-chat-main{display:flex;flex-direction:column;min-width:0;height:clamp(520px,68vh,720px);border:1px solid var(--ol-line-soft);border-radius:15px;background:var(--ol-surface);overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.04)}
.ol-chat-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-height:50px;padding:8px 13px;border-bottom:1px solid var(--ol-line-soft);background:linear-gradient(180deg,var(--ol-bg),transparent)}
.ol-chat-head-title{display:flex;align-items:center;gap:7px;font-size:13px;font-weight:650;min-width:0;max-width:46%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ol-chat-head-title svg{color:var(--ol-accent);flex:0 0 auto}
.ol-chat-head-title span{overflow:hidden;text-overflow:ellipsis}
.ol-head-tools{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-left:auto}
.ol-head-label{font-size:11px;color:var(--ol-muted);margin-left:3px}
.ol-segmented{display:inline-flex;padding:2px;border-radius:8px;background:var(--ol-bg);border:1px solid var(--ol-line-soft)}
.ol-segmented button{appearance:none;border:0;border-radius:6px;background:transparent;color:var(--ol-muted);font-size:11.5px;line-height:1;padding:5px 7px;cursor:pointer;white-space:nowrap}
.ol-segmented button[aria-pressed="true"]{background:var(--ol-surface);color:var(--ol-text);font-weight:650;box-shadow:0 1px 2px rgba(0,0,0,.1)}
.ol-toggle-pill{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 8px;border-radius:8px;border:1px solid var(--ol-line-soft);background:var(--ol-bg);color:var(--ol-muted);font-size:11.5px;font-weight:580;cursor:pointer;white-space:nowrap}
.ol-toggle-pill[aria-pressed="true"]{border-color:rgba(37,99,235,.35);background:rgba(37,99,235,.10);color:var(--ol-accent)}
.ol-toggle-pill[disabled]{opacity:.45;cursor:not-allowed}
.ol-messages{flex:1;min-height:0;overflow-y:auto;padding:18px 20px 14px;display:flex;flex-direction:column;gap:14px;scrollbar-width:thin;scrollbar-color:var(--ol-line) transparent}
.ol-msg-user{display:flex;justify-content:flex-end}
.ol-msg-user-inner{max-width:84%;padding:9px 13px;border-radius:14px 14px 5px 14px;background:rgba(37,99,235,.11);border:1px solid rgba(37,99,235,.18);font-size:14px;line-height:1.65;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--ol-text)}
.ol-msg-assistant{display:flex;align-items:flex-start;gap:9px;min-width:0}
.ol-assistant-avatar{width:28px;height:28px;flex:0 0 28px;border-radius:9px;display:grid;place-items:center;color:#fff;background:linear-gradient(135deg,#0f766e,#2563eb);margin-top:1px}
.ol-msg-assistant-body{flex:1;min-width:0;display:flex;flex-direction:column;gap:5px}
.ol-assistant-name{font-size:11.5px;color:var(--ol-muted);line-height:1.3;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.ol-assistant-name b{color:var(--ol-text);font-weight:620}
.ol-assistant-card{border:1px solid var(--ol-line-soft);border-radius:5px 14px 14px 14px;background:var(--ol-bg);padding:10px 13px;min-width:0;max-width:100%}
.ol-msg-text{font-size:14px;line-height:1.72;overflow-wrap:anywhere;word-break:break-word}
.ol-text-block{white-space:pre-wrap}
.ol-rich > * + *{margin-top:8px}
.ol-code{margin:8px 0 4px;border:1px solid var(--ol-line-soft);border-radius:10px;overflow:hidden;background:rgba(15,23,42,.05)}
.ol-code-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 7px 4px 11px;border-bottom:1px solid var(--ol-line-soft);font-family:var(--ol-mono);font-size:10.5px;color:var(--ol-muted);background:rgba(127,127,127,.06)}
.ol-code pre{margin:0;padding:10px 12px;overflow-x:auto;font-family:var(--ol-mono);font-size:12.5px;line-height:1.6;color:var(--ol-text);white-space:pre;tab-size:2}
.ol-copy{border:0;background:transparent;color:var(--ol-muted);font-size:11px;padding:3px 6px;border-radius:6px;cursor:pointer;display:inline-flex;align-items:center;gap:4px;font-family:inherit}
.ol-copy:hover{background:var(--ol-soft);color:var(--ol-text)}
.ol-thinking{margin-bottom:8px;padding:0 0 0 9px;border-left:2px solid var(--ol-line)}
.ol-thinking-toggle{display:inline-flex;align-items:center;gap:4px;border:0;background:transparent;color:var(--ol-muted);font-size:11.5px;padding:0;cursor:pointer;line-height:1.5}
.ol-thinking-toggle:hover{color:var(--ol-text)}
.ol-thinking-toggle svg{transition:transform .15s}
.ol-thinking-toggle[aria-expanded="true"] svg{transform:rotate(90deg)}
.ol-thinking-body{margin-top:5px;font-size:12.5px;line-height:1.62;color:var(--ol-muted);white-space:pre-wrap;overflow-wrap:anywhere;max-height:190px;overflow-y:auto}
.ol-tools{display:flex;flex-direction:column;gap:7px;margin-bottom:8px}
.ol-tool{border:1px solid var(--ol-line-soft);border-radius:9px;background:var(--ol-surface);padding:7px 9px;font-size:12px;min-width:0}
.ol-tool-head{display:flex;align-items:center;gap:6px;font-weight:620;flex-wrap:wrap}
.ol-tool-head svg{color:var(--ol-accent);flex:0 0 auto}
.ol-tool-args{font-family:var(--ol-mono);font-size:11px;color:var(--ol-muted);margin-top:3px;overflow-wrap:anywhere;white-space:pre-wrap}
.ol-tool-result{margin-top:6px;padding-top:6px;border-top:1px dashed var(--ol-line-soft);font-size:12px;line-height:1.55;overflow-wrap:anywhere;white-space:pre-wrap}
.ol-tool-result.err{color:var(--ol-err)}
.ol-tool-pending{display:inline-flex;align-items:center;gap:5px;color:var(--ol-muted);font-size:11.5px;margin-top:5px}
.ol-msg-meta{display:flex;gap:9px;flex-wrap:wrap;font-size:11px;color:var(--ol-faint);padding:0 3px}
.ol-msg-stopped{font-size:12px;color:var(--ol-warn);margin-top:7px;display:flex;align-items:center;gap:5px}
.ol-inline-error{display:flex;align-items:flex-start;gap:7px;color:var(--ol-err);font-size:12.5px;line-height:1.55;margin-top:7px;overflow-wrap:anywhere}
.ol-inline-error svg{flex:0 0 auto;margin-top:2px}
.ol-chat-empty{margin:auto;display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center;max-width:440px;padding:16px 8px;width:100%}
.ol-orb{width:56px;height:56px;border-radius:18px;display:grid;place-items:center;color:#fff;background:radial-gradient(circle at 28% 22%,#5eead4 0%,#0f766e 36%,#1d4ed8 100%);box-shadow:0 9px 22px rgba(29,78,216,.22)}
.ol-chat-empty h2{margin:2px 0 0;font-size:18px;font-weight:660;letter-spacing:-.01em}
.ol-chat-empty p{margin:0;font-size:12.5px;line-height:1.65;color:var(--ol-muted)}
.ol-suggests{display:grid;grid-template-columns:1fr 1fr;gap:8px;width:100%;margin-top:4px}
.ol-suggest{display:flex;flex-direction:column;align-items:flex-start;gap:3px;padding:10px 11px;border:1px solid var(--ol-line-soft);border-radius:11px;background:var(--ol-surface);color:var(--ol-text);text-align:left;cursor:pointer;font-size:12.5px;line-height:1.45;transition:border-color .15s,transform .15s,background .15s}
.ol-suggest:hover:not([disabled]){border-color:rgba(37,99,235,.45);background:rgba(37,99,235,.05);transform:translateY(-1px)}
.ol-suggest b{font-weight:620;font-size:12.5px}
.ol-suggest span{font-size:11.5px;color:var(--ol-muted)}
.ol-suggest[disabled]{opacity:.5;cursor:not-allowed}
.ol-offline-chat{display:flex;flex-direction:column;gap:10px;align-items:center;margin:auto;max-width:380px;text-align:center;padding:20px}
.ol-offline-chat h2{margin:0;font-size:17px;font-weight:650}
.ol-offline-chat p{margin:0;color:var(--ol-muted);font-size:12.5px;line-height:1.65}
.ol-composer{padding:9px 12px 10px;border-top:1px solid var(--ol-line-soft);background:var(--ol-surface)}
.ol-composer-box{display:flex;align-items:flex-end;gap:7px;padding:6px 7px 6px 12px;border:1px solid var(--ol-line);border-radius:13px;background:var(--ol-surface);transition:border-color .15s,box-shadow .15s}
.ol-composer-box:focus-within{border-color:var(--ol-accent);box-shadow:0 0 0 3px rgba(37,99,235,.11)}
.ol-composer textarea{flex:1;min-width:0;border:0;outline:0;resize:none;background:transparent;color:var(--ol-text);font-size:14px;line-height:1.55;padding:6px 0;min-height:36px;max-height:150px}
.ol-composer textarea::placeholder{color:var(--ol-faint)}
.ol-send{width:35px;height:35px;flex:0 0 35px;border:0;border-radius:10px;display:grid;place-items:center;background:var(--ol-accent);color:#fff;cursor:pointer;transition:opacity .15s,transform .1s}
.ol-send:hover:not([disabled]){filter:brightness(1.08)}
.ol-send:active:not([disabled]){transform:scale(.96)}
.ol-send[disabled]{opacity:.42;cursor:not-allowed}
.ol-stop{height:35px;padding:0 10px;border-radius:10px;border:1px solid rgba(220,38,38,.35);background:rgba(220,38,38,.07);color:var(--ol-err);font-size:12px;font-weight:620;display:inline-flex;align-items:center;gap:5px;cursor:pointer;white-space:nowrap}
.ol-stop:hover{background:rgba(220,38,38,.13)}
.ol-composer-hint{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:11px;color:var(--ol-faint);padding:5px 3px 0}
.ol-pull-card{background:radial-gradient(100% 200% at 100% 0%,rgba(15,118,110,.10),transparent 52%),var(--ol-surface)}
.ol-input-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.ol-input,.ol-select{height:36px;border-radius:9px;border:1px solid var(--ol-line);background:var(--ol-surface);color:var(--ol-text);font-size:13px;padding:0 10px;outline:0;min-width:0;transition:border-color .15s,box-shadow .15s}
.ol-input::placeholder{color:var(--ol-faint)}
.ol-input:focus,.ol-select:focus{border-color:var(--ol-accent);box-shadow:0 0 0 3px rgba(37,99,235,.12)}
.ol-input.grow{flex:1;min-width:190px}
.ol-input.mono{font-family:var(--ol-mono);font-size:12.5px}
.ol-pull-examples{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:9px;font-size:11.5px;color:var(--ol-muted)}
.ol-chip{display:inline-flex;align-items:center;height:24px;padding:0 8px;border-radius:7px;border:1px solid var(--ol-line-soft);background:var(--ol-bg);color:var(--ol-muted);font-size:11.5px;font-family:var(--ol-mono);cursor:pointer;transition:background .14s,color .14s}
.ol-chip:hover:not([disabled]){background:var(--ol-soft);color:var(--ol-text)}
.ol-chip[disabled]{opacity:.5;cursor:not-allowed}
.ol-pull-note{margin:8px 0 0;font-size:11.5px;color:var(--ol-faint);line-height:1.6}
.ol-progress{margin-top:15px;padding:12px 13px;border:1px solid var(--ol-line-soft);border-radius:11px;background:var(--ol-bg)}
.ol-progress-top{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:12.5px;font-weight:580}
.ol-progress-top span:last-child{font-family:var(--ol-mono);font-size:11.5px;color:var(--ol-muted);text-align:right}
.ol-progress-track{height:7px;border-radius:6px;background:var(--ol-soft-2);overflow:hidden;margin-top:8px}
.ol-progress-fill{height:100%;border-radius:6px;background:linear-gradient(90deg,#0f766e,#2563eb);transition:width .3s ease}
.ol-progress.ok .ol-progress-fill{background:var(--ol-ok)}
.ol-progress.err .ol-progress-fill{background:var(--ol-err)}
.ol-progress-sub{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:8px;font-size:11.5px;color:var(--ol-muted)}
.ol-progress.err .ol-progress-top{color:var(--ol-err)}
.ol-model-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(265px,1fr));gap:10px;margin-top:14px}
.ol-model-card{display:flex;flex-direction:column;gap:10px;padding:13px 14px;border:1px solid var(--ol-line-soft);border-radius:12px;background:var(--ol-bg);min-width:0}
.ol-model-card-head{display:flex;align-items:flex-start;gap:9px;min-width:0}
.ol-cube{width:33px;height:33px;flex:0 0 33px;display:grid;place-items:center;border-radius:9px;background:rgba(37,99,235,.10);color:var(--ol-accent)}
.ol-model-card-name{font-size:13px;font-weight:650;overflow-wrap:anywhere;line-height:1.4;min-width:0;flex:1}
.ol-card-tags{display:flex;gap:5px;flex-wrap:wrap}
.ol-card-meta{display:flex;gap:5px 12px;flex-wrap:wrap;font-size:11.5px;color:var(--ol-muted)}
.ol-model-actions{display:flex;gap:7px;flex-wrap:wrap;align-items:center;margin-top:auto;padding-top:2px}
.ol-confirm{display:flex;flex-direction:column;gap:8px;padding:9px 10px;border-radius:9px;background:rgba(220,38,38,.07);border:1px solid rgba(220,38,38,.25);font-size:12px;line-height:1.55}
.ol-confirm-actions{display:flex;gap:6px;flex-wrap:wrap}
.ol-models-empty{margin-top:14px}
.ol-info-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:9px;margin-top:13px}
.ol-info-item{padding:9px 11px;border-radius:10px;background:var(--ol-bg);border:1px solid var(--ol-line-soft);min-width:0}
.ol-info-item .l{font-size:11px;color:var(--ol-muted);margin-bottom:3px}
.ol-info-item .v{font-size:12.5px;font-weight:560;overflow-wrap:anywhere;line-height:1.5}
.ol-info-item .v.mono{font-family:var(--ol-mono);font-size:11.5px;font-weight:450}
.ol-engine-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}
.ol-log{margin:11px 0 0;padding:11px 12px;border-radius:10px;border:1px solid var(--ol-line-soft);background:rgba(127,127,127,.07);font-family:var(--ol-mono);font-size:11.5px;line-height:1.6;color:var(--ol-muted);max-height:190px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere}
.ol-form-grid{display:flex;flex-direction:column}
.ol-field{display:grid;grid-template-columns:minmax(140px,200px) minmax(0,1fr);gap:8px 18px;padding:13px 0;border-bottom:1px solid var(--ol-line-soft);align-items:start}
.ol-field:last-child{border-bottom:0;padding-bottom:2px}
.ol-field-label{font-size:13px;font-weight:600;line-height:1.5}
.ol-field-label small{display:block;margin-top:3px;font-size:11.5px;font-weight:400;color:var(--ol-muted);line-height:1.55}
.ol-control{display:flex;flex-direction:column;gap:7px;min-width:0}
.ol-control .ol-input,.ol-control .ol-select{width:100%}
.ol-range-row{display:flex;align-items:center;gap:10px}
.ol-range-row input[type="range"]{flex:1;min-width:0;accent-color:var(--ol-accent);cursor:pointer}
.ol-range-value{width:74px;text-align:center;flex:0 0 74px}
.ol-switch{position:relative;width:38px;height:22px;border-radius:11px;border:0;background:var(--ol-soft-2);cursor:pointer;padding:0;transition:background .18s;flex:0 0 38px}
.ol-switch::after{content:"";position:absolute;left:3px;top:3px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.22);transition:transform .18s}
.ol-switch[aria-checked="true"]{background:var(--ol-accent)}
.ol-switch[aria-checked="true"]::after{transform:translateX(16px)}
.ol-switch[disabled]{opacity:.5;cursor:not-allowed}
.ol-switch-row{display:flex;align-items:center;gap:9px;font-size:12.5px;color:var(--ol-muted)}
.ol-form-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:15px;padding-top:13px;border-top:1px solid var(--ol-line-soft)}
.ol-form-actions .hint{font-size:11.5px;color:var(--ol-faint);flex:1;min-width:150px}
.ol-update-result{margin-top:12px;display:flex;flex-direction:column;gap:9px}
.ol-update-meta{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--ol-muted);min-width:0}
.ol-update-meta b{color:var(--ol-text);font-weight:600}
.ol-inline-code{font-family:var(--ol-mono);font-size:11.5px;padding:1px 5px;border-radius:5px;background:var(--ol-soft);overflow-wrap:anywhere}
.ol-restart-note{padding:10px 12px;border:1px solid rgba(217,119,6,.4);border-radius:10px;background:rgba(217,119,6,.09);font-size:12.5px;line-height:1.65;color:var(--ol-text);display:flex;gap:8px;align-items:flex-start}
.ol-restart-note svg{color:var(--ol-warn);flex:0 0 auto;margin-top:2px}
.ol-update-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.ol-muted{color:var(--ol-muted)}
.ol-small{font-size:12px;line-height:1.65}
.ol-break{overflow-wrap:anywhere}
.ol-footer{display:flex;gap:6px 12px;align-items:center;justify-content:space-between;flex-wrap:wrap;font-size:11.5px;color:var(--ol-faint);padding:0 3px 4px}
.ol-footer code{font-family:var(--ol-mono);font-size:11px}
@keyframes ol-spin{to{transform:rotate(360deg)}}
@keyframes ol-pulse{0%,100%{opacity:1}50%{opacity:.35}}
@keyframes ol-fade{from{opacity:0;transform:translateY(-3px)}to{opacity:1;transform:none}}
@keyframes ol-shine{from{background-position:200% 0}to{background-position:-200% 0}}
@media (max-width:780px){.ol-chat{grid-template-columns:1fr}.ol-model-list{flex-direction:row;max-height:none;overflow-x:auto;padding:2px 1px 5px}.ol-model-item{flex:0 0 auto;min-width:160px;max-width:220px}.ol-model-info{margin-top:0;flex-direction:row;flex-wrap:wrap;align-items:center;gap:6px 16px}.ol-model-info-title{flex:1 0 100%}.ol-chat-main{height:620px}.ol-field{grid-template-columns:1fr;gap:8px}.ol-suggests{grid-template-columns:1fr}.ol-hero{padding:16px}.ol-card{padding:15px}}
@media (max-width:480px){.ol-hero h1{font-size:20px}.ol-status-meta{max-width:170px}.ol-chat-head-title{max-width:100%;flex:1 0 100%}.ol-head-tools{margin-left:0}.ol-messages{padding:14px 13px}.ol-composer{padding:8px}.ol-tab{padding:0 10px}.ol-chat-main{height:580px}}
@media (prefers-reduced-motion:reduce){.ol-root *,.ol-root *::before,.ol-root *::after{animation-duration:.001ms!important;animation-iteration-count:1!important;transition-duration:.001ms!important}}
`;

    /* ------------------------------------------------------------------ */
    /* Shared helpers                                                      */
    /* ------------------------------------------------------------------ */

    function cx() {
      return Array.prototype.slice.call(arguments).filter(Boolean).join(" ");
    }

    function errorMessage(error, fallback) {
      if (error && typeof error.message === "string" && error.message) return error.message;
      return fallback || "操作失败";
    }

    async function api(path, options = {}) {
      const init = { cache: "no-store", ...options };
      if (init.body !== undefined && typeof init.body !== "string") {
        init.headers = { "content-type": "application/json", ...(init.headers || {}) };
        init.body = JSON.stringify(init.body);
      }
      const response = await fetch(`${API}/${path}`, init);
      const text = await response.text();
      let payload = null;
      if (text) {
        try {
          payload = JSON.parse(text);
        } catch {
          payload = null;
        }
      }
      if (!response.ok) {
        const error = new Error(
          (payload && (payload.error || payload.message)) || `请求失败（HTTP ${response.status}）`,
        );
        error.status = response.status;
        error.code = payload && payload.code;
        throw error;
      }
      return payload || {};
    }

    function formatBytes(value) {
      const n = Number(value);
      if (!Number.isFinite(n) || n <= 0) return "0 B";
      const units = ["B", "KB", "MB", "GB", "TB"];
      const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
      const v = n / Math.pow(1024, i);
      return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
    }

    function formatNumber(value) {
      const n = Number(value);
      if (!Number.isFinite(n)) return "—";
      if (n >= 1000000000) return `${(n / 1000000000).toFixed(1)}B`;
      if (n >= 1000000) return `${(n / 1000000).toFixed(n >= 10000000 ? 0 : 1)}M`;
      if (n >= 1000) return `${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}K`;
      return String(n);
    }

    function formatEpoch(seconds) {
      const n = Number(seconds);
      if (!Number.isFinite(n) || n <= 0) return "";
      try {
        return new Date(n * 1000).toLocaleString("zh-CN", {
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        });
      } catch {
        return "";
      }
    }

    function shortDigest(digest) {
      const s = String(digest || "");
      return s.length > 16 ? `${s.slice(0, 10)}…${s.slice(-4)}` : s;
    }

    function clampPercent(value) {
      const n = Number(value);
      if (!Number.isFinite(n)) return 0;
      return Math.max(0, Math.min(100, n));
    }

    const CAP_LABELS = {
      tools: "工具调用",
      thinking: "深度思考",
      vision: "视觉理解",
      embedding: "向量嵌入",
      completion: "文本补全",
      insert: "代码补全",
    };

    const ICON_PATHS = {
      spark: ["M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z", "M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z"],
      cube: ["M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z", "M4.2 7.7L12 12l7.8-4.3", "M12 12v9"],
      server: ["M4 4h16v6H4z", "M4 14h16v6H4z", "M8 7h.01", "M8 17h.01"],
      sliders: ["M4 6h10", "M18 6h2", "M4 12h2", "M10 12h10", "M4 18h6", "M14 18h6", "M14 4v4", "M6 10v4", "M10 16v4"],
      refresh: ["M20 11a8 8 0 10-2.3 5.7", "M20 4v7h-7"],
      send: ["M12 19V5", "M6 11l6-6 6 6"],
      stop: ["M7 7h10v10H7z"],
      plus: ["M12 5v14", "M5 12h14"],
      trash: ["M4 7h16", "M9 7V4h6v3", "M6 7l1 13h10l1-13", "M10 11v5", "M14 11v5"],
      check: ["M5 12.5l4.3 4.5L19 7"],
      alert: ["M12 4l9 16H3L12 4z", "M12 10v4", "M12 17h.01"],
      info: ["M12 21a9 9 0 100-18 9 9 0 000 18z", "M12 11v5", "M12 8h.01"],
      play: ["M8 5l11 7-11 7V5z"],
      power: ["M12 3v9", "M6.3 6.8a8 8 0 1011.4 0"],
      copy: ["M9 9h11v11H9z", "M5 15H4V4h11v1"],
      wrench: ["M14.5 6.5a4 4 0 00-5.6 5.6L3 18l3 3 5.9-5.9a4 4 0 005.6-5.6l-2.3 2.3-2.6-2.6 2.3-2.3z"],
      chevron: ["M9 6l6 6-6 6"],
      down: ["M12 5v14", "M6 13l6 6 6-6"],
      clock: ["M12 21a9 9 0 100-18 9 9 0 000 18z", "M12 7v5l3 2"],
      x: ["M6 6l12 12", "M18 6L6 18"],
      cloud: ["M7 18a4 4 0 01-.4-8 6 6 0 0111.5 1.5A3.5 3.5 0 0117.5 18H7z"],
      rocket: ["M12 3c3 1 5 4 5 8l-2.2 2.2H9.2L7 11c0-4 2-7 5-8z", "M12 3v0c0 0 0 0 0 0", "M9.2 13.2L6 14l1.5 2.5L10 19l.8-3.2", "M14.8 13.2L18 14l-1.5 2.5L14 19l-.8-3.2", "M12 9h.01"],
      edit: ["M4 20h4l10.5-10.5-4-4L4 16v4z", "M13.5 6.5l4 4"],
      external: ["M14 4h6v6", "M20 4l-9 9", "M18 13v6H5V6h6"],
      download: ["M12 4v11", "M7 10l5 5 5-5", "M4 19h16"],
      key: ["M14 10a4 4 0 10-3.5 3.97L8 16.5V19H4v-4l6.5-6.5A4 4 0 0014 10z", "M15 8h.01"],
    };

    function Icon({ name, size = 16, spin = false, className = "" }) {
      const paths = ICON_PATHS[name] || ICON_PATHS.info;
      return h(
        "svg",
        {
          width: size,
          height: size,
          viewBox: "0 0 24 24",
          fill: "none",
          stroke: "currentColor",
          strokeWidth: 1.8,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          "aria-hidden": "true",
          className: cx(spin && "ol-spin", className),
        },
        paths.map((d, i) => h("path", { key: i, d })),
      );
    }

    function Spinner({ size = 14 }) {
      return h(Icon, { name: "refresh", size, spin: true });
    }

    function Badge({ tone, children, title }) {
      return h("span", { className: cx("ol-tag", tone), title }, children);
    }

    function Switch({ checked, onChange, label, disabled = false }) {
      return h("button", {
        type: "button",
        className: "ol-switch",
        role: "switch",
        "aria-checked": !!checked,
        "aria-label": label,
        disabled,
        onClick: () => onChange(!checked),
      });
    }

    function CopyButton({ text, small = false }) {
      const [copied, setCopied] = useState(false);
      const timer = useRef(null);
      useEffect(() => () => clearTimeout(timer.current), []);
      async function copy(event) {
        event.stopPropagation();
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setCopied(false), 1500);
        } catch {
          setCopied(false);
        }
      }
      return h(
        "button",
        { type: "button", className: "ol-copy", onClick: copy, title: "复制到剪贴板" },
        h(Icon, { name: copied ? "check" : "copy", size: small ? 11 : 12 }),
        copied ? "已复制" : "复制",
      );
    }

    function CodeBlock({ code, lang }) {
      return h(
        "div",
        { className: "ol-code" },
        h(
          "div",
          { className: "ol-code-head" },
          h("span", null, lang || "code"),
          h(CopyButton, { text: code, small: true }),
        ),
        h("pre", null, h("code", null, code)),
      );
    }

    function renderRichText(text) {
      if (!text) return null;
      const parts = String(text).split("```");
      return parts.map((part, index) => {
        if (index % 2 === 0) {
          if (!part) return null;
          return h("div", { key: `t${index}`, className: "ol-text-block" }, part);
        }
        let code = part;
        let lang = "";
        const nl = code.indexOf("\n");
        if (nl > -1) {
          const candidate = code.slice(0, nl).trim();
          if (/^[\\w+#.\\-]{1,24}$/.test(candidate)) {
            lang = candidate;
            code = code.slice(nl + 1);
          }
        } else if (/^[\\w+#.\\-]{1,24}$/.test(code.trim())) {
          lang = code.trim();
          code = "";
        }
        return h(CodeBlock, { key: `c${index}`, code: code.replace(/\n$/, ""), lang });
      });
    }

    function RichText({ text }) {
      return h("div", { className: "ol-rich" }, renderRichText(text));
    }

    /* ------------------------------------------------------------------ */
    /* Chat                                                                */
    /* ------------------------------------------------------------------ */

    const THINK_OPTIONS = [
      { value: "auto", label: "自动" },
      { value: "on", label: "开启" },
      { value: "off", label: "关闭" },
    ];

    const CHAT_SUGGESTIONS = [
      { title: "认识一下", hint: "让模型做个简短自我介绍", prompt: "请用三句话介绍你自己，并说明你适合做哪些本地任务。" },
      {
        title: "调用时间工具",
        hint: "真实工具回环演示",
        prompt: "现在几点了？请调用 get_current_time 工具，然后用中文告诉我具体时间。",
        needsTools: true,
      },
      { title: "写段代码", hint: "快速排序与示例", prompt: "用 Python 写一个快速排序，并给出一个示例。" },
      { title: "压缩要点", hint: "提炼三条关键信息", prompt: "把下面这段话压缩成三条要点：本地运行大模型，可以让敏感数据留在自己的电脑上；模型首次使用需要下载，之后可离线推理；如果显存不足，模型会变慢，但通常仍可使用。" },
      { title: "英文润色", hint: "改写并解释改动", prompt: "请把这句话改写得更自然、更正式，并用中文解释你改了什么：We need finish this task before Friday." },
      { title: "解释概念", hint: "用通俗的话讲清楚", prompt: "用通俗的语言解释什么是量化（quantization），以及它为什么能让大模型在普通电脑上运行。" },
    ];

    function ThinkingBlock({ text, streaming }) {
      const [open, setOpen] = useState(false);
      const wasStreaming = useRef(false);
      useEffect(() => {
        if (streaming && !wasStreaming.current) setOpen(true);
        wasStreaming.current = streaming;
      }, [streaming]);
      return h(
        "div",
        { className: "ol-thinking" },
        h(
          "button",
          {
            type: "button",
            className: "ol-thinking-toggle",
            "aria-expanded": open,
            onClick: () => setOpen((v) => !v),
          },
          h(Icon, { name: "chevron", size: 12 }),
          streaming ? "正在思考…" : "思考过程",
        ),
        open ? h("div", { className: "ol-thinking-body" }, text || "…") : null,
      );
    }

    function ToolCallCard({ call }) {
      let argsText = "";
      if (call.arguments !== undefined) {
        argsText = typeof call.arguments === "string" ? call.arguments : JSON.stringify(call.arguments);
      }
      let resultText = "";
      if (call.done) {
        if (call.ok === false) {
          resultText = call.result && call.result.error ? String(call.result.error) : "工具执行失败";
        } else if (call.result && call.result.formatted) {
          resultText = String(call.result.formatted);
          if (call.result.timezone) resultText += `\n时区：${call.result.timezone}`;
        } else if (typeof call.result === "string") {
          resultText = call.result;
        } else {
          try {
            resultText = JSON.stringify(call.result, null, 2);
          } catch {
            resultText = String(call.result);
          }
        }
      }
      return h(
        "div",
        { className: "ol-tool" },
        h(
          "div",
          { className: "ol-tool-head" },
          h(Icon, { name: "wrench", size: 13 }),
          h("span", null, call.name || "工具"),
          call.done
            ? h(Badge, { tone: call.ok === false ? "err" : "ok" }, call.ok === false ? "失败" : "已完成")
            : null,
        ),
        argsText && argsText !== "{}" ? h("div", { className: "ol-tool-args" }, argsText) : null,
        call.done
          ? h("div", { className: cx("ol-tool-result", call.ok === false && "err") }, resultText || "（无返回内容）")
          : h("div", { className: "ol-tool-pending" }, h(Spinner, { size: 12 }), "正在执行…"),
      );
    }

    function MessageView({ message, modelLabel }) {
      if (message.role === "user") {
        return h("div", { className: "ol-msg-user" }, h("div", { className: "ol-msg-user-inner" }, message.content));
      }
      const hasTools = Array.isArray(message.toolCalls) && message.toolCalls.length > 0;
      const usage = message.usage;
      return h(
        "div",
        { className: "ol-msg-assistant" },
        h("div", { className: "ol-assistant-avatar" }, h(Icon, { name: "spark", size: 15 })),
        h(
          "div",
          { className: "ol-msg-assistant-body" },
          h(
            "div",
            { className: "ol-assistant-name" },
            h("b", null, "本地模型"),
            modelLabel ? h("span", null, modelLabel) : null,
          ),
          h(
            "div",
            { className: "ol-assistant-card" },
            message.thinking ? h(ThinkingBlock, { text: message.thinking, streaming: !!message.streaming && !message.content }) : null,
            hasTools
              ? h("div", { className: "ol-tools" }, message.toolCalls.map((call) => h(ToolCallCard, { key: call.key, call })))
              : null,
            message.content
              ? h("div", { className: "ol-msg-text" }, h(RichText, { text: message.content }))
              : message.streaming && !hasTools
                ? h("div", { className: "ol-tool-pending" }, h(Spinner, { size: 13 }), message.thinking ? "正在组织回答…" : "正在思考…")
                : !message.error && !message.stopped
                  ? h("div", { className: "ol-msg-text ol-muted" }, "（模型返回了空内容）")
                  : null,
            message.streaming && message.content ? h("div", { className: "ol-tool-pending" }, h(Spinner, { size: 12 }), "正在生成…") : null,
            message.stopped
              ? h("div", { className: "ol-msg-stopped" }, h(Icon, { name: "stop", size: 12 }), "已停止生成")
              : null,
            message.error
              ? h("div", { className: "ol-inline-error", role: "alert" }, h(Icon, { name: "alert", size: 14 }), h("span", null, message.error))
              : null,
          ),
          usage
            ? h(
                "div",
                { className: "ol-msg-meta" },
                h("span", null, `输入 ${formatNumber(usage.inputTokens)} tokens`),
                h("span", null, `输出 ${formatNumber(usage.outputTokens)} tokens`),
                message.rounds > 1 ? h("span", null, `${message.rounds} 轮工具回环`) : null,
                message.elapsedMs ? h("span", null, `${(message.elapsedMs / 1000).toFixed(1)} 秒`) : null,
              )
            : null,
        ),
      );
    }

    function ChatPanel(props) {
      const {
        status,
        models,
        modelsLoading,
        modelsWarning,
        selectedModel,
        setSelectedModel,
        refreshModels,
        busy,
        runAction,
        onGoModels,
        onGoEngine,
      } = props;
      const running = !!status.running;
      const starting = !!status.starting;
      const [messages, setMessages] = useState([]);
      const [conversation, setConversation] = useState([]);
      const [input, setInput] = useState("");
      const [streaming, setStreaming] = useState(false);
      const [chatError, setChatError] = useState("");
      const [chatThink, setChatThink] = useState(() => {
        const mode = status.config && status.config.thinkMode;
        return mode === "on" || mode === "off" ? mode : "auto";
      });
      const [toolsEnabled, setToolsEnabled] = useState(true);
      const abortRef = useRef(null);
      const scrollRef = useRef(null);
      const taRef = useRef(null);

      const chatModels = useMemo(() => models.filter((m) => m.chatCapable), [models]);
      const selectedInfo = chatModels.find((m) => m.id === selectedModel) || null;
      const supportsThinking = !!(selectedInfo && selectedInfo.capabilities && selectedInfo.capabilities.includes("thinking"));
      const supportsTools = !!(selectedInfo && selectedInfo.capabilities && selectedInfo.capabilities.includes("tools"));
      const effectiveTools = supportsTools && toolsEnabled;
      const hasMessages = messages.length > 0;

      useEffect(() => {
        if (running && models.length === 0 && !modelsLoading) refreshModels();
      }, [running, models.length, modelsLoading, refreshModels]);

      useEffect(() => {
        const el = scrollRef.current;
        if (el) el.scrollTop = el.scrollHeight;
      }, [messages, streaming]);

      useEffect(() => {
        const el = taRef.current;
        if (!el) return;
        el.style.height = "auto";
        el.style.height = `${Math.min(el.scrollHeight || 38, 150)}px`;
      }, [input]);

      useEffect(() => {
        return () => {
          if (abortRef.current) abortRef.current.abort();
        };
      }, []);

      const patchAssistant = useCallback((id, patch) => {
        setMessages((prev) =>
          prev.map((m) => {
            if (m.id !== id) return m;
            return typeof patch === "function" ? { ...m, ...patch(m) } : { ...m, ...patch };
          }),
        );
      }, []);

      const send = useCallback(
        async (override) => {
          const text = String(override !== undefined ? override : input).trim();
          if (!text || streaming) return;
          if (!running) {
            setChatError("Ollama 服务未运行，请先启动服务。");
            return;
          }
          if (!selectedModel) {
            setChatError("请先在左侧选择一个对话模型。");
            return;
          }
          setChatError("");
          const userId = `u-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          const assistantId = `a-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          const modelForRequest = selectedModel;
          const outbound = [...conversation, { role: "user", content: text }];
          setConversation(outbound);
          setMessages((prev) => [
            ...prev,
            { id: userId, role: "user", content: text },
            {
              id: assistantId,
              role: "assistant",
              content: "",
              thinking: "",
              toolCalls: [],
              usage: null,
              rounds: 0,
              error: null,
              stopped: false,
              streaming: true,
              model: modelForRequest,
            },
          ]);
          setInput("");
          setStreaming(true);
          const controller = new AbortController();
          abortRef.current = controller;
          const startedAt = performance.now();
          let acc = "";
          let saved = false;
          let finished = false;
          function saveAssistant() {
            if (saved || !acc.trim()) return;
            saved = true;
            setConversation((prev) => [...prev, { role: "assistant", content: acc }]);
          }
          function handleEvent(event) {
            if (!event || typeof event !== "object") return;
            const round = Number(event.round) || 1;
            switch (event.type) {
              case "reasoning_delta":
                if (typeof event.text === "string") {
                  patchAssistant(assistantId, (m) => ({ thinking: (m.thinking || "") + event.text }));
                }
                break;
              case "content_delta":
                if (typeof event.text === "string") {
                  acc += event.text;
                  patchAssistant(assistantId, (m) => ({ content: (m.content || "") + event.text }));
                }
                break;
              case "tool_call": {
                const key = `${round}-${event.index}-${event.name}`;
                patchAssistant(assistantId, (m) => {
                  const list = Array.isArray(m.toolCalls) ? m.toolCalls.slice() : [];
                  if (!list.some((c) => c.key === key)) {
                    list.push({
                      key,
                      round,
                      index: event.index,
                      name: event.name,
                      arguments: event.arguments,
                      result: null,
                      done: false,
                    });
                  }
                  return { toolCalls: list };
                });
                break;
              }
              case "tool_result":
                patchAssistant(assistantId, (m) => {
                  const list = (m.toolCalls || []).map((c) =>
                    c.round === round && c.index === event.index
                      ? { ...c, name: event.name || c.name, arguments: event.arguments !== undefined ? event.arguments : c.arguments, result: event.result, ok: event.ok !== false, done: true }
                      : c,
                  );
                  return { toolCalls: list };
                });
                break;
              case "usage":
                patchAssistant(assistantId, (m) => ({
                  usage: {
                    inputTokens: Number(event.inputTokens) || 0,
                    outputTokens: Number(event.outputTokens) || 0,
                    totalTokens: Number(event.totalTokens) || 0,
                  },
                }));
                break;
              case "done":
                finished = true;
                saveAssistant();
                patchAssistant(assistantId, {
                  streaming: false,
                  rounds: Number(event.rounds) || 1,
                  finishReason: event.reason,
                  elapsedMs: Math.max(1, Math.round(performance.now() - startedAt)),
                });
                break;
              case "error":
                if (event.code === "ABORTED") {
                  patchAssistant(assistantId, { stopped: true, streaming: false });
                } else {
                  patchAssistant(assistantId, { error: event.message || "模型请求失败", streaming: false });
                }
                break;
              default:
                break;
            }
          }
          try {
            const response = await fetch(`${API}/chat`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              cache: "no-store",
              signal: controller.signal,
              body: JSON.stringify({
                model: modelForRequest,
                messages: outbound,
                think: supportsThinking ? chatThink : "auto",
                toolsEnabled: supportsTools && toolsEnabled,
              }),
            });
            if (!response.ok) {
              let detail = "";
              try {
                const payload = await response.json();
                detail = (payload && (payload.error || payload.message)) || "";
              } catch {
                detail = "";
              }
              throw new Error(detail || `请求失败（HTTP ${response.status}）`);
            }
            if (!response.body || typeof response.body.getReader !== "function") {
              throw new Error("当前浏览器环境不支持流式读取响应。");
            }
            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = "";
            let streamError = null;
            const consumeLine = (line) => {
              const trimmed = line.trim();
              if (!trimmed) return;
              let event;
              try {
                event = JSON.parse(trimmed);
              } catch {
                return;
              }
              if (event.type === "error" && event.code !== "ABORTED") streamError = event.message || "模型请求失败";
              handleEvent(event);
            };
            while (true) {
              const chunk = await reader.read();
              if (chunk.done) break;
              buffer += decoder.decode(chunk.value, { stream: true });
              let nl;
              while ((nl = buffer.indexOf("\n")) !== -1) {
                consumeLine(buffer.slice(0, nl));
                buffer = buffer.slice(nl + 1);
              }
            }
            buffer += decoder.decode();
            if (buffer.trim()) consumeLine(buffer);
            if (streamError && !finished) throw new Error(streamError);
            if (!finished && !controller.signal.aborted) {
              throw new Error("模型流式响应意外中断，已保留收到的内容。");
            }
          } catch (error) {
            if (error && (error.name === "AbortError" || controller.signal.aborted)) {
              saveAssistant();
              patchAssistant(assistantId, { streaming: false, stopped: true });
            } else {
              patchAssistant(assistantId, { streaming: false, error: errorMessage(error, "模型请求失败") });
            }
          } finally {
            if (abortRef.current === controller) abortRef.current = null;
            setStreaming(false);
            patchAssistant(assistantId, (m) => ({ streaming: false }));
            setTimeout(() => {
              if (taRef.current) taRef.current.focus();
            }, 0);
          }
        },
        [
          input,
          streaming,
          running,
          selectedModel,
          conversation,
          patchAssistant,
          supportsThinking,
          supportsTools,
          chatThink,
          toolsEnabled,
        ],
      );

      function stop() {
        if (abortRef.current) abortRef.current.abort();
      }

      function newChat() {
        if (streaming) return;
        setMessages([]);
        setConversation([]);
        setChatError("");
        setTimeout(() => {
          if (taRef.current) taRef.current.focus();
        }, 0);
      }

      function onKeyDown(event) {
        if (event.key === "Enter" && !event.shiftKey) {
          if (event.nativeEvent && event.nativeEvent.isComposing) return;
          if (event.isComposing) return;
          event.preventDefault();
          send();
        }
      }

      function renderRail() {
        if (modelsLoading && chatModels.length === 0) {
          return h(
            "div",
            { className: "ol-model-list", "aria-busy": "true" },
            h("div", { className: "ol-skel" }),
            h("div", { className: "ol-skel" }),
            h("div", { className: "ol-skel" }),
          );
        }
        if (!running) {
          return h(
            "div",
            { className: "ol-rail-note" },
            h(Icon, { name: starting ? "refresh" : "server", size: 18, spin: starting }),
            h("span", null, starting ? "Ollama 服务正在启动，请稍候…" : "服务未运行。启动后这里会列出可用的本地模型。"),
          );
        }
        if (chatModels.length === 0) {
          return h(
            "div",
            { className: "ol-rail-note" },
            h(Icon, { name: "cube", size: 18 }),
            h("span", null, "还没有可对话的模型。先拉取一个模型，例如 qwen3:0.6b。"),
            h(
              "button",
              { type: "button", className: "ol-btn sm teal", onClick: onGoModels },
              h(Icon, { name: "download", size: 13 }),
              "去拉取模型",
            ),
          );
        }
        return h(
          "div",
          { className: "ol-model-list", role: "listbox", "aria-label": "已安装模型" },
          chatModels.map((m) =>
            h(
              "button",
              {
                key: m.id,
                type: "button",
                role: "option",
                className: "ol-model-item",
                "aria-selected": m.id === selectedModel,
                disabled: streaming,
                title: streaming ? "生成过程中不能切换模型" : m.name,
                onClick: () => {
                  setSelectedModel(m.id);
                  setChatError("");
                },
              },
              h("span", { className: cx("ol-dot", m.running && "ok"), "aria-label": m.running ? "已加载" : "未加载" }),
              h(
                "span",
                { className: "ol-model-text" },
                h("span", { className: "ol-model-name" }, m.name),
                h("span", { className: "ol-model-sub" }, `${formatBytes(m.size)} · ${(m.details && (m.details.parameter_size || m.details.family)) || "本地模型"}`),
                h(
                  "span",
                  { className: "ol-mini-tags" },
                  m.capabilities && m.capabilities.includes("tools") ? h("span", { className: "ol-tag accent" }, "工具") : null,
                  m.capabilities && m.capabilities.includes("thinking") ? h("span", { className: "ol-tag warn" }, "思考") : null,
                  m.capabilities && m.capabilities.includes("vision") ? h("span", { className: "ol-tag" }, "视觉") : null,
                ),
              ),
            ),
          ),
        );
      }

      const detailRows = [];
      if (selectedInfo) {
        if (selectedInfo.contextLength) detailRows.push(["上下文长度", `${formatNumber(selectedInfo.contextLength)} tokens`]);
        const d = selectedInfo.details || {};
        if (d.quantization_level) detailRows.push(["量化精度", d.quantization_level]);
        if (d.family) detailRows.push(["模型家族", d.family]);
        if (selectedInfo.running) detailRows.push(["显存状态", selectedInfo.expiresAt ? `已加载 · ${formatEpoch(selectedInfo.expiresAt)} 到期` : "已加载到内存"]);
      }

      let body;
      if (!hasMessages) {
        if (!running) {
          body = h(
            "div",
            { className: "ol-offline-chat" },
            h("div", { className: "ol-orb" }, h(Icon, { name: starting ? "refresh" : "cloud", size: 26, spin: starting })),
            h("h2", null, starting ? "正在启动本地服务…" : "服务还没准备好"),
            h(
              "p",
              null,
              starting
                ? "Ollama 正在初始化，通常只需要几秒钟。"
                : status.engine && status.engine.found
                  ? `已检测到 Ollama，但当前 ${status.endpoint} 没有响应。点击下方按钮启动本地服务。`
                  : "尚未检测到可用的 Ollama 安装。可以前往「引擎」一键下载安装，或在设置中指定已有程序路径。",
            ),
            !starting && status.engine && status.engine.found
              ? h(
                  "button",
                  {
                    type: "button",
                    className: "ol-btn primary",
                    disabled: busy === "engine-start",
                    onClick: () => runAction("engine-start", () => api("engine/start", { method: "POST" }), "Ollama 服务已启动"),
                  },
                  busy === "engine-start" ? h(Spinner) : h(Icon, { name: "play", size: 14 }),
                  busy === "engine-start" ? "正在启动…" : "启动本地服务",
                )
              : !starting
                ? h("button", { type: "button", className: "ol-btn teal", onClick: onGoEngine }, h(Icon, { name: "download", size: 14 }), "前往引擎安装")
                : h(Spinner, { size: 20 }),
          );
        } else if (chatModels.length === 0) {
          body = h(
            "div",
            { className: "ol-offline-chat" },
            h("div", { className: "ol-orb" }, h(Icon, { name: "cube", size: 25 })),
            h("h2", null, modelsLoading ? "正在读取本地模型…" : "选一个模型开始对话"),
            h("p", null, modelsLoading ? "正在向 Ollama 查询已安装的模型。" : "本机还没有对话模型。前往「模型」页拉取，下载完成后会自动回到这里。"),
            !modelsLoading ? h("button", { type: "button", className: "ol-btn teal", onClick: onGoModels }, h(Icon, { name: "download", size: 14 }), "前往模型管理") : null,
          );
        } else {
          const suggestions = CHAT_SUGGESTIONS.filter((s) => !s.needsTools || effectiveTools);
          body = h(
            "div",
            { className: "ol-chat-empty" },
            h("div", { className: "ol-orb" }, h(Icon, { name: "spark", size: 26 })),
            h("h2", null, "在本机，和模型聊聊"),
            h(
              "p",
              null,
              selectedModel ? `已选择 ${selectedModel}。提示词和回复都只在本机处理。` : "先从左侧选择一个模型。",
            ),
            h(
              "div",
              { className: "ol-suggests" },
              suggestions.map((s) =>
                h(
                  "button",
                  {
                    key: s.title,
                    type: "button",
                    className: "ol-suggest",
                    disabled: !selectedModel || streaming,
                    onClick: () => send(s.prompt),
                  },
                  h("b", null, s.title),
                  h("span", null, s.hint),
                ),
              ),
            ),
          );
        }
      } else {
        body = messages.map((m) => h(MessageView, { key: m.id, message: m, modelLabel: m.model || selectedModel }));
      }

      return h(
        "div",
        { className: "ol-chat" },
        h(
          "aside",
          { className: "ol-model-rail" },
          h(
            "div",
            { className: "ol-rail-head" },
            h("span", { className: "ol-rail-title" }, `本地模型${chatModels.length ? ` · ${chatModels.length}` : ""}`),
            h(
              "button",
              {
                type: "button",
                className: "ol-btn ghost icon sm",
                title: "刷新模型列表",
                "aria-label": "刷新模型列表",
                disabled: !running || modelsLoading,
                onClick: () => refreshModels(),
              },
              h(Icon, { name: "refresh", size: 13, spin: modelsLoading }),
            ),
          ),
          renderRail(),
          modelsWarning && running
            ? h("div", { className: "ol-small", style: { color: "var(--ol-warn)", padding: "0 2px" } }, modelsWarning)
            : null,
          selectedInfo
            ? h(
                "div",
                { className: "ol-model-info" },
                h("div", { className: "ol-model-info-title" }, selectedInfo.name),
                detailRows.map(([k, v]) => h("div", { key: k, className: "ol-kv" }, h("span", null, k), h("b", null, v))),
                selectedInfo.capabilities && selectedInfo.capabilities.length
                  ? h(
                      "div",
                      { className: "ol-mini-tags" },
                      selectedInfo.capabilities.map((c) => h("span", { key: c, className: "ol-tag" }, CAP_LABELS[c] || c)),
                    )
                  : null,
              )
            : null,
        ),
        h(
          "section",
          { className: "ol-chat-main", "aria-label": "本地模型对话" },
          h(
            "header",
            { className: "ol-chat-head" },
            h(
              "div",
              { className: "ol-chat-head-title", title: selectedModel || "对话" },
              h(Icon, { name: "spark", size: 15 }),
              h("span", null, selectedModel || "对话实验台"),
            ),
            h(
              "div",
              { className: "ol-head-tools" },
              selectedInfo && supportsThinking
                ? h(
                    React.Fragment,
                    null,
                    h("span", { className: "ol-head-label" }, "思考"),
                    h(
                      "div",
                      { className: "ol-segmented", role: "group", "aria-label": "思考模式" },
                      THINK_OPTIONS.map((opt) =>
                        h(
                          "button",
                          {
                            key: opt.value,
                            type: "button",
                            "aria-pressed": chatThink === opt.value,
                            disabled: streaming,
                            onClick: () => setChatThink(opt.value),
                          },
                          opt.label,
                        ),
                      ),
                    ),
                  )
                : null,
              selectedInfo
                ? h(
                    "button",
                    {
                      type: "button",
                      className: "ol-toggle-pill",
                      "aria-pressed": supportsTools && toolsEnabled,
                      disabled: streaming || !supportsTools,
                      title: supportsTools ? "允许模型调用演示工具 get_current_time" : "当前模型未声明工具调用能力",
                      onClick: () => setToolsEnabled((v) => !v),
                    },
                    h(Icon, { name: "wrench", size: 12 }),
                    supportsTools ? (toolsEnabled ? "工具开" : "工具关") : "无工具能力",
                  )
                : null,
              h(
                "button",
                { type: "button", className: "ol-btn ghost icon sm", title: "新对话", "aria-label": "新对话", disabled: streaming || !hasMessages, onClick: newChat },
                h(Icon, { name: "plus", size: 15 }),
              ),
            ),
          ),
          !running && hasMessages
            ? h(
                "div",
                { className: "ol-banner warn", style: { margin: "10px 12px 0", borderRadius: "9px" }, role: "status" },
                h(Icon, { name: starting ? "refresh" : "alert", size: 15, spin: starting }),
                h("span", null, starting ? "服务正在启动，完成后可继续对话。" : "本地服务当前不可用，历史消息仍保留。可前往「引擎」启动服务。"),
              )
            : null,
          h("div", { className: "ol-messages", ref: scrollRef, role: "log", "aria-live": "polite", "aria-label": "对话消息" }, body),
          chatError
            ? h("div", { className: "ol-banner error", style: { margin: "0 12px 8px", padding: "8px 10px", borderRadius: "9px" }, role: "alert" }, h(Icon, { name: "alert", size: 15 }), h("span", null, chatError))
            : null,
          h(
            "div",
            { className: "ol-composer" },
            h(
              "div",
              { className: "ol-composer-box" },
              h("textarea", {
                ref: taRef,
                rows: 1,
                value: input,
                placeholder: selectedInfo ? `向 ${selectedModel} 提问…` : "先选择一个本地模型…",
                "aria-label": "输入消息",
                disabled: streaming,
                onChange: (e) => setInput(e.target.value),
                onKeyDown,
              }),
              streaming
                ? h("button", { type: "button", className: "ol-stop", onClick: stop }, h(Icon, { name: "stop", size: 13 }), "停止")
                : h(
                    "button",
                    {
                      type: "button",
                      className: "ol-send",
                      title: "发送（Enter）",
                      "aria-label": "发送消息",
                      disabled: !running || !selectedInfo || !input.trim(),
                      onClick: () => send(),
                    },
                    h(Icon, { name: "send", size: 17 }),
                  ),
            ),
            h(
              "div",
              { className: "ol-composer-hint" },
              h("span", null, "Enter 发送 · Shift + Enter 换行"),
              h("span", null, supportsThinking ? "可展开思考过程 · 推理与内容由本机模型生成" : "回答由本机模型生成，请核对重要信息"),
            ),
          ),
        ),
      );
    }

    /* ------------------------------------------------------------------ */
    /* Models: pull, inspect, unload, delete                               */
    /* ------------------------------------------------------------------ */

    const PULL_IDLE = {
      active: false,
      raw: "",
      message: "",
      completed: 0,
      total: 0,
      percent: 0,
      layers: [],
      error: "",
      success: false,
      canceled: false,
      model: "",
    };

    const PULL_EXAMPLES = ["qwen3:0.6b", "qwen3:8b", "deepseek-r1:8b", "llama3.2:3b"];

    function pullLabel(raw) {
      const s = String(raw || "");
      if (!s) return "正在准备下载…";
      if (s === "pulling manifest") return "正在获取模型清单…";
      if (s.startsWith("pulling")) return "正在检查模型层…";
      if (s.startsWith("downloading")) return "正在下载模型文件…";
      if (s.startsWith("verifying")) return "正在校验文件完整性…";
      if (s.startsWith("writing manifest")) return "正在写入模型清单…";
      if (s.startsWith("removing")) return "正在清理旧模型层…";
      if (s === "success") return "下载完成";
      return s;
    }

    function ModelsPanel(props) {
      const { status, models, modelsLoading, modelsWarning, refreshModels, runAction, busy, selectedModel, setSelectedModel } = props;
      const running = !!status.running;
      const starting = !!status.starting;
      const [pullModel, setPullModel] = useState("");
      const [pull, setPull] = useState(PULL_IDLE);
      const [confirmName, setConfirmName] = useState("");
      const [pullInputError, setPullInputError] = useState("");
      const pullAbortRef = useRef(null);
      const layersRef = useRef({});

      useEffect(() => {
        return () => {
          if (pullAbortRef.current) pullAbortRef.current.abort();
        };
      }, []);

      const CHAT_EXAMPLES = ["qwen3:0.6b", "deepseek-r1:8b", "llama3.2:3b"];
      const MODEL_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]*(?::[A-Za-z0-9._-]+)?$/;

      async function startPull(event) {
        if (event && event.preventDefault) event.preventDefault();
        if (pull.active) return;
        const name = pullModel.trim();
        if (!name) {
          setPullInputError("请输入要拉取的模型名称，例如 qwen3:0.6b");
          return;
        }
        if (!MODEL_NAME_RE.test(name) || name.length > 160) {
          setPullInputError("模型名称格式不正确，示例：qwen3:0.6b 或 library/qwen3:8b");
          return;
        }
        if (!running) {
          setPullInputError("Ollama 服务未运行，请先启动服务。");
          return;
        }
        setPullInputError("");
        layersRef.current = {};
        const controller = new AbortController();
        pullAbortRef.current = controller;
        setPull({ ...PULL_IDLE, active: true, model: name, message: "正在准备下载…" });
        let doneOk = false;
        try {
          const response = await fetch(`${API}/pull`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            cache: "no-store",
            signal: controller.signal,
            body: JSON.stringify({ model: name }),
          });
          if (!response.ok) {
            let detail = "";
            try {
              const payload = await response.json();
              detail = (payload && (payload.error || payload.message)) || "";
            } catch {
              detail = "";
            }
            throw new Error(detail || `拉取请求失败（HTTP ${response.status}）`);
          }
          if (!response.body || typeof response.body.getReader !== "function") {
            throw new Error("当前浏览器环境不支持流式读取下载进度。");
          }
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          const consumeLine = (line) => {
            const trimmed = line.trim();
            if (!trimmed) return;
            let chunk;
            try {
              chunk = JSON.parse(trimmed);
            } catch {
              return;
            }
            if (chunk.error) throw new Error(String(chunk.error));
            if (chunk.status === "error") throw new Error(chunk.error || "模型拉取失败");
            if (chunk.status === "success") doneOk = true;
            if (chunk.digest) {
              const previous = layersRef.current[chunk.digest] || { digest: chunk.digest, total: 0, completed: 0 };
              layersRef.current[chunk.digest] = {
                digest: chunk.digest,
                status: chunk.status || previous.status,
                total: Number(chunk.total) || previous.total || 0,
                completed: chunk.completed !== undefined ? Number(chunk.completed) || 0 : previous.completed || 0,
              };
            }
            const layers = Object.values(layersRef.current);
            const total = layers.reduce((sum, l) => sum + (l.total || 0), 0);
            const completed = layers.reduce((sum, l) => sum + Math.min(l.completed || 0, l.total || (l.completed || 0)), 0);
            setPull((prev) => ({
              ...prev,
              raw: chunk.status || prev.raw,
              message: doneOk ? "下载完成" : pullLabel(chunk.status) + (chunk.status && chunk.status.startsWith("downloading") && chunk.digest ? ` · ${shortDigest(chunk.digest)}` : ""),
              total,
              completed,
              percent: doneOk ? 100 : total > 0 ? clampPercent(Math.round((completed / total) * 100)) : prev.percent,
              layers: layers.map((l) => ({ ...l })),
            }));
          };
          while (true) {
            const read = await reader.read();
            if (read.done) break;
            buffer += decoder.decode(read.value, { stream: true });
            let nl;
            while ((nl = buffer.indexOf("\n")) !== -1) {
              consumeLine(buffer.slice(0, nl));
              buffer = buffer.slice(nl + 1);
            }
          }
          buffer += decoder.decode();
          if (buffer.trim()) consumeLine(buffer);
          if (!doneOk) throw new Error("下载连接提前结束，未收到服务端完成确认。");
          setPull((prev) => ({
            ...prev,
            active: false,
            success: true,
            percent: 100,
            message: "下载完成，模型已安装",
            layers: prev.layers.map((l) => ({ ...l, status: "success", completed: l.total || l.completed })),
          }));
          setPullModel("");
          props.notify("ok", `${name} 已下载完成，可以在「对话」中使用。`);
          const refreshed = await refreshModels();
          if (refreshed && Array.isArray(refreshed.models) && refreshed.models.some((m) => m.id === name)) {
            setSelectedModel(name);
          }
        } catch (error) {
          if (error && (error.name === "AbortError" || controller.signal.aborted)) {
            setPull((prev) => ({ ...prev, active: false, canceled: true, success: false, error: "", message: "已取消下载" }));
          } else {
            setPull((prev) => ({ ...prev, active: false, success: false, error: errorMessage(error, "模型拉取失败"), message: "下载失败" }));
          }
        } finally {
          if (pullAbortRef.current === controller) pullAbortRef.current = null;
        }
      }

      function cancelPull() {
        if (pullAbortRef.current) pullAbortRef.current.abort();
        setPull((prev) => ({ ...prev, message: "正在取消下载…" }));
      }

      async function unload(model) {
        return runAction(
          `unload:${model.id}`,
          async () => {
            const res = await api("unload", { method: "POST", body: { model: model.id } });
            await refreshModels();
            return res;
          },
          `已从内存卸载 ${model.id}`,
        );
      }

      async function remove(model) {
        const res = await runAction(
          `delete:${model.id}`,
          async () => {
            const out = await api("delete", { method: "POST", body: { model: model.id } });
            await refreshModels();
            return out;
          },
          `已删除模型 ${model.id}`,
        );
        if (res) setConfirmName("");
      }

      function renderPullProgress() {
        if (!pull.active && !pull.success && !pull.error && !pull.canceled) return null;
        const percent = pull.success ? 100 : clampPercent(pull.percent);
        const activeLayers = pull.layers
          .filter((l) => l.total > 0)
          .sort((a, b) => (b.total - b.completed) - (a.total - a.completed))
          .slice(0, 6);
        return h(
          "div",
          { className: cx("ol-progress", pull.success && "ok", pull.error && "err"), role: "status", "aria-live": "polite" },
          h(
            "div",
            { className: "ol-progress-top" },
            h(
              "span",
              null,
              pull.active ? h(Spinner, { size: 12 }) : null,
              pull.active ? " " : null,
              pull.active ? pull.message || "正在拉取…" : pull.success ? pull.message : pull.error ? "下载失败" : pull.message || "已取消下载",
            ),
            h(
              "span",
              null,
              pull.success ? "100%" : pull.total > 0 ? `${pull.completed ? formatBytes(pull.completed) : "0 B"} / ${formatBytes(pull.total)} · ${percent}%` : pull.active ? "" : "",
            ),
          ),
          h("div", { className: "ol-progress-track", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": percent }, h("div", { className: "ol-progress-fill", style: { width: `${percent}%` } })),
          activeLayers.length
            ? h(
                "div",
                { className: "ol-progress-sub" },
                activeLayers.map((l) =>
                  h(
                    "span",
                    { key: l.digest, className: "ol-layer-chip", title: l.digest },
                    shortDigest(l.digest),
                    l.status === "success" || (l.total > 0 && l.completed >= l.total) ? " ✓" : l.total > 0 ? ` · ${clampPercent(Math.round((l.completed / l.total) * 100))}%` : "",
                  ),
                ),
              )
            : null,
          pull.error ? h("div", { className: "ol-inline-error", role: "alert" }, h(Icon, { name: "alert", size: 14 }), h("span", null, pull.error)) : null,
          pull.canceled ? h("div", { className: "ol-small ol-muted", style: { marginTop: "6px" } }, "已请求 Ollama 停止下载，未完成的模型不会出现在已安装列表中。") : null,
        );
      }

      const installed = Array.isArray(models) ? models : [];

      return h(
        "div",
        { className: "ol-models" },
        h(
          "section",
          { className: "ol-card ol-pull-card" },
          h(
            "div",
            { className: "ol-card-head" },
            h(
              "div",
              null,
              h("h2", { className: "ol-card-title" }, h(Icon, { name: "download", size: 17 }), "拉取新模型"),
              h("p", { className: "ol-card-desc" }, "从 Ollama 官方模型库下载到本机。首次需要联网并占用磁盘空间，下载完成后即可离线使用。"),
            ),
            h(Badge, { tone: running ? "ok" : starting ? "warn" : "err" }, running ? "服务在线" : starting ? "正在启动" : "服务离线"),
          ),
          h(
            "form",
            { className: "ol-input-row", onSubmit: startPull },
            h("input", {
              className: "ol-input mono grow",
              value: pullModel,
              placeholder: "输入模型名称，例如 qwen3:0.6b",
              "aria-label": "要拉取的模型名称",
              spellCheck: false,
              autoCapitalize: "off",
              autoComplete: "off",
              disabled: pull.active,
              onChange: (e) => {
                setPullModel(e.target.value);
                if (pullInputError) setPullInputError("");
                if (pull.success || pull.error || pull.canceled) setPull(PULL_IDLE);
              },
            }),
            pull.active
              ? h("button", { type: "button", className: "ol-btn danger", onClick: cancelPull }, h(Icon, { name: "stop", size: 13 }), "取消下载")
              : h(
                  "button",
                  { type: "submit", className: "ol-btn teal", disabled: !running || !pullModel.trim() || !!busy },
                  h(Icon, { name: "download", size: 14 }),
                  "开始拉取",
                ),
          ),
          pullInputError ? h("div", { className: "ol-inline-error", role: "alert" }, h(Icon, { name: "alert", size: 14 }), h("span", null, pullInputError)) : null,
          h(
            "div",
            { className: "ol-pull-examples" },
            h("span", null, "试试："),
            CHAT_EXAMPLES.map((name) =>
              h("button", { key: name, type: "button", className: "ol-chip", disabled: pull.active, onClick: () => { setPullModel(name); setPullInputError(""); } }, name),
            ),
            h("span", { style: { marginLeft: "2px", color: "var(--ol-faint)" } }, "小贴士：0.6b 体积小，适合先验证流程"),
          ),
          renderPullProgress(),
          !running && !pull.active
            ? h(
                "div",
                { className: "ol-banner warn", style: { marginTop: "12px", padding: "8px 10px" }, role: "status" },
                h(Icon, { name: "info", size: 15 }),
                h("span", null, starting ? "服务正在启动，稍后会自动恢复。你可以先输入模型名称。" : "拉取模型需要 Ollama 服务在线。请到「引擎」页启动服务或安装运行时。"),
              )
            : null,
        ),
        h(
          "section",
          { className: "ol-card", style: { marginTop: "12px" } },
          h(
            "div",
            { className: "ol-card-head" },
            h(
              "div",
              null,
              h("h2", { className: "ol-card-title" }, h(Icon, { name: "cube", size: 17 }), "已安装模型", installed.length ? h("span", { className: "ol-count" }, installed.length) : null),
              h("p", { className: "ol-card-desc" }, "这些模型已经保存在本机。已加载到显存的模型可以直接卸载以释放内存；删除模型会移除本地文件，需要时得重新下载。"),
            ),
            h(
              "button",
              { type: "button", className: "ol-btn sm", disabled: !running || modelsLoading, onClick: () => refreshModels() },
              h(Icon, { name: "refresh", size: 13, spin: modelsLoading }),
              modelsLoading ? "正在读取…" : "刷新列表",
            ),
          ),
          modelsWarning && running ? h("div", { className: "ol-banner warn", style: { marginTop: "10px", padding: "8px 10px" }, role: "status" }, h(Icon, { name: "alert", size: 15 }), h("span", null, modelsWarning)) : null,
          !running
            ? h(
                "div",
                { className: "ol-banner", style: { marginTop: "12px" }, role: "status" },
                h(Icon, { name: starting ? "refresh" : "server", size: 15, spin: starting }),
                h("span", null, starting ? "Ollama 正在启动，模型列表稍后加载…" : "本地服务未运行，暂时无法读取已安装模型。"),
              )
            : modelsLoading && installed.length === 0
              ? h("div", { className: "ol-model-grid" }, h("div", { className: "ol-skel", style: { height: "128px" } }), h("div", { className: "ol-skel", style: { height: "128px" } }))
              : installed.length === 0
                ? h(
                    "div",
                    { className: "ol-banner ol-models-empty" },
                    h(Icon, { name: "cube", size: 16 }),
                    h("span", null, "本机还没有安装任何模型。在上方输入名称并点击「开始拉取」即可下载第一个模型。"),
                  )
                : h(
                    "div",
                    { className: "ol-model-grid" },
                    installed.map((m) => {
                      const caps = Array.isArray(m.capabilities) ? m.capabilities : [];
                      const d = m.details || {};
                      const isConfirm = confirmName === m.id;
                      return h(
                        "article",
                        { key: m.id, className: "ol-model-card" },
                        h(
                          "div",
                          { className: "ol-model-card-head" },
                          h("div", { className: "ol-cube" }, h(Icon, { name: "cube", size: 17 })),
                          h("div", { className: "ol-model-card-name" }, m.name || m.id),
                          m.running ? h(Badge, { tone: "ok", title: m.expiresAt ? `到期时间 ${formatEpoch(m.expiresAt)}` : "已加载到内存" }, "已加载") : null,
                        ),
                        h(
                          "div",
                          { className: "ol-card-tags" },
                          caps.length
                            ? caps.map((c) => h(Badge, { key: c, tone: c === "tools" ? "accent" : c === "thinking" ? "warn" : undefined }, CAP_LABELS[c] || c))
                            : h(Badge, null, m.chatCapable ? "文本模型" : "其他模型"),
                        ),
                        h(
                          "div",
                          { className: "ol-card-meta" },
                          h("span", null, `大小 ${formatBytes(m.size)}`),
                          m.contextLength ? h("span", null, `上下文 ${formatNumber(m.contextLength)}` ) : null,
                          d.quantization_level ? h("span", null, `量化 ${d.quantization_level}`) : null,
                          m.sizeVram ? h("span", null, `显存 ${formatBytes(m.sizeVram)}`) : null,
                        ),
                        isConfirm
                          ? h(
                              "div",
                              { className: "ol-confirm", role: "alertdialog", "aria-label": `确认删除 ${m.id}` },
                              h("span", null, "删除后会从磁盘移除该模型，下次使用需要重新下载。确定删除吗？"),
                              h(
                                "div",
                                { className: "ol-confirm-actions" },
                                h(
                                  "button",
                                  { type: "button", className: "ol-btn sm danger", disabled: busy === `delete:${m.id}`, onClick: () => remove(m) },
                                  busy === `delete:${m.id}` ? h(Spinner, { size: 12 }) : h(Icon, { name: "trash", size: 12 }),
                                  "确认删除",
                                ),
                                h("button", { type: "button", className: "ol-btn sm", disabled: busy === `delete:${m.id}`, onClick: () => setConfirmName("") }, "取消"),
                              ),
                            )
                          : h(
                              "div",
                              { className: "ol-model-actions" },
                              m.running
                                ? h(
                                    "button",
                                    { type: "button", className: "ol-btn sm", disabled: !!busy, onClick: () => unload(m) },
                                    busy === `unload:${m.id}` ? h(Spinner, { size: 12 }) : h(Icon, { name: "power", size: 12 }),
                                    busy === `unload:${m.id}` ? "卸载中…" : "从显存卸载",
                                  )
                                : null,
                              h(
                                "button",
                                { type: "button", className: "ol-btn sm danger", disabled: !!busy || pull.active, title: pull.active ? "下载进行中，请稍后再试" : "删除本地模型", onClick: () => setConfirmName(m.id) },
                                h(Icon, { name: "trash", size: 12 }),
                                "删除",
                              ),
                              m.id === selectedModel && m.chatCapable ? h("span", { className: "ol-small ol-muted", style: { marginLeft: "auto" } }, "当前对话模型") : null,
                            ),
                      );
                    }),
                  ),
        ),
      );
    }

    /* ------------------------------------------------------------------ */
    /* Engine: lifecycle, runtime installer, network settings              */
    /* ------------------------------------------------------------------ */

    const ENGINE_SOURCES = {
      configured: "设置中指定的路径",
      managed: "插件托管的运行时",
      common: "系统常见安装位置",
      path: "系统 PATH",
    };

    const INSTALL_PHASES = {
      idle: "空闲",
      checking: "正在查询最新版本…",
      resolving: "正在查询最新版本…",
      metadata: "正在读取发布信息…",
      downloading: "正在下载 Ollama…",
      verifying: "正在校验安装包…",
      extracting: "正在解压运行时…",
      installing: "正在安装文件…",
      starting: "正在启动 Ollama…",
      done: "安装完成",
      error: "安装失败",
    };

    function TargetBanner({ target, owned, running, busy, onPrepare }) {
      if (!target) return null;
      const active = !!target.active;
      const downloading = target.phase === "downloading";
      const tone = target.phase === "error" ? "error" : target.phase === "ready" ? "ok" : target.installed ? "warn" : "";
      const badgeTone = target.phase === "error" ? "err" : target.phase === "ready" ? "ok" : active ? "accent" : target.installed ? "warn" : "warn";
      const badgeText = target.phase === "error" ? "准备失败" : target.phase === "ready" ? "已启动" : downloading ? `下载中 ${target.percent || 0}%` : active ? "正在准备" : target.installed ? "已安装 · 待启动" : "尚未下载";
      const buttonText = active ? "正在准备…" : target.installed ? "启动模型" : "下载并启动";
      return h(
        "div",
        { className: cx("ol-banner", tone), style: { marginBottom: "12px" }, role: "status", "aria-live": "polite" },
        active ? h(Spinner, { size: 15 }) : h(Icon, { name: target.phase === "error" ? "alert" : target.phase === "ready" ? "check" : "box", size: 15 }),
        h(
          "div",
          { style: { flex: "1", minWidth: 0 } },
          h(
            "div",
            { style: { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" } },
            h("strong", null, `目标模型 ${target.label || target.model}`),
            h("code", { className: "ol-mono-inline" }, target.model),
            h(Badge, { tone: badgeTone }, badgeText),
          ),
          h("div", { style: { marginTop: "3px" } }, target.error ? `${target.message}：${target.error}` : target.message),
          downloading
            ? h(
                "div",
                null,
                h("div", { className: "ol-progress-track", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": target.percent || 0, style: { marginTop: "7px" } }, h("div", { className: "ol-progress-fill", style: { width: `${target.percent || 0}%` } })),
                target.total > 0 ? h("div", { className: "ol-progress-sub" }, `${formatBytes(target.completed)} / ${formatBytes(target.total)} · ${target.percent || 0}%`) : null,
              )
            : null,
          running && !owned
            ? h("div", { style: { marginTop: "5px", fontSize: "12px" } }, "注意：当前复用外部启动的 Ollama。关闭 DSH 不会停止这个外部实例；CPU/GPU 切换需先退出外部 Ollama，让插件托管启动。")
            : null,
        ),
        !active
          ? h("button", { type: "button", className: "ol-btn primary", disabled: !!busy || !running, onClick: onPrepare }, h(Icon, { name: target.installed ? "play" : "download", size: 14 }), busy === "target-prepare" ? "提交中…" : buttonText)
          : null,
      );
    }

    function EngineForm({ config, busy, onSave }) {
      const pick = (c) => ({
        host: String((c && c.host) || "127.0.0.1"),
        port: String((c && c.port) || 11434),
        autoStart: !!(c && c.autoStart),
        device: String((c && c.device) || "auto"),
        autoPrepare: c && typeof c.autoPrepare === "boolean" ? c.autoPrepare : true,
        enginePath: String((c && c.enginePath) || ""),
        modelsDir: String((c && c.modelsDir) || ""),
      });
      const [draft, setDraft] = useState(() => pick(config));
      const [localError, setLocalError] = useState("");
      const savedHost = config && config.host;
      const savedPort = config && config.port;
      const savedAuto = config && config.autoStart;
      const savedDevice = config && config.device;
      const savedPrepare = config && config.autoPrepare;
      const savedEngine = config && config.enginePath;
      const savedModels = config && config.modelsDir;
      useEffect(() => {
        setDraft(pick(config));
      }, [savedHost, savedPort, savedAuto, savedDevice, savedPrepare, savedEngine, savedModels]);

      async function submit(event) {
        event.preventDefault();
        const port = Number(draft.port);
        if (!Number.isInteger(port) || port < 1024 || port > 65535) {
          setLocalError("端口必须是 1024 到 65535 之间的整数。");
          return;
        }
        if (!["127.0.0.1", "localhost", "::1"].includes(draft.host)) {
          setLocalError("监听地址仅支持本机回环地址。");
          return;
        }
        if (draft.enginePath.includes('"')) {
          setLocalError("程序路径中不能包含双引号。");
          return;
        }
        setLocalError("");
        const res = await onSave({
          host: draft.host,
          port,
          autoStart: !!draft.autoStart,
          device: draft.device,
          autoPrepare: !!draft.autoPrepare,
          enginePath: draft.enginePath.trim(),
          modelsDir: draft.modelsDir.trim(),
        });
        if (!res) setLocalError("保存失败，请查看上方提示。");
      }

      const dirty =
        draft.host !== String((config && config.host) || "127.0.0.1") ||
        draft.port !== String((config && config.port) || 11434) ||
        draft.autoStart !== !!(config && config.autoStart) ||
        draft.device !== String((config && config.device) || "auto") ||
        draft.autoPrepare !== (config && typeof config.autoPrepare === "boolean" ? config.autoPrepare : true) ||
        draft.enginePath !== String((config && config.enginePath) || "") ||
        draft.modelsDir !== String((config && config.modelsDir) || "");
      const isBusy = busy === "engine-config-save";

      return h(
        "form",
        { className: "ol-form-grid", onSubmit: submit },
        h(
          "div",
          { className: "ol-field" },
          h("label", { className: "ol-field-label", htmlFor: "ol-engine-host" }, "监听地址", h("small", null, "只接受回环地址，不对局域网或公网暴露服务。")),
          h(
            "div",
            { className: "ol-control" },
            h(
              "select",
              { id: "ol-engine-host", className: "ol-select", value: draft.host, disabled: isBusy, onChange: (e) => setDraft((d) => ({ ...d, host: e.target.value })) },
              h("option", { value: "127.0.0.1" }, "127.0.0.1（推荐）"),
              h("option", { value: "localhost" }, "localhost"),
              h("option", { value: "::1" }, "::1（IPv6 本机）"),
            ),
          ),
        ),
        h(
          "div",
          { className: "ol-field" },
          h("label", { className: "ol-field-label", htmlFor: "ol-engine-port" }, "服务端口", h("small", null, "Ollama HTTP API 监听端口，默认 11434。")),
          h(
            "div",
            { className: "ol-control", style: { maxWidth: "190px" } },
            h("input", {
              id: "ol-engine-port",
              className: "ol-input mono",
              type: "number",
              min: 1024,
              max: 65535,
              step: 1,
              value: draft.port,
              disabled: isBusy,
              onChange: (e) => setDraft((d) => ({ ...d, port: e.target.value })),
            }),
          ),
        ),
        h(
          "div",
          { className: "ol-field" },
          h("label", { className: "ol-field-label", htmlFor: "ol-engine-device" }, "推理设备", h("small", null, "CPU / GPU 仅对插件自己启动的 Ollama 生效；切换后会自动重启托管服务。外部的 Ollama 需先退出。")),
          h(
            "div",
            { className: "ol-control", style: { maxWidth: "260px" } },
            h(
              "select",
              { id: "ol-engine-device", className: "ol-select", value: draft.device, disabled: isBusy, onChange: (e) => setDraft((d) => ({ ...d, device: e.target.value })) },
              h("option", { value: "auto" }, "自动（由 Ollama 选择）"),
              h("option", { value: "cpu" }, "CPU（强制不使用显卡）"),
              h("option", { value: "gpu" }, "GPU（使用可用显卡）"),
            ),
          ),
        ),
        h(
          "div",
          { className: "ol-field" },
          h("div", { className: "ol-field-label", id: "ol-prepare-label" }, "启动目标模型", h("small", null, "服务就绪后自动下载并加载 Qwen3.5-4B（qwen3.5:4b · Q4_K_M，约 3.3 GB）。已有模型会跳过下载。")),
          h(
            "div",
            { className: "ol-control" },
            h(
              "div",
              { className: "ol-switch-row" },
              h(Switch, { checked: draft.autoPrepare, onChange: (v) => setDraft((d) => ({ ...d, autoPrepare: v })), label: "自动下载并启动 Qwen3.5-4B", disabled: isBusy }),
              h("span", null, draft.autoPrepare ? "已开启：DSH 启动后自动准备并加载模型" : "已关闭：需要时在顶部状态区手动准备并启动"),
            ),
          ),
        ),
        h(
          "div",
          { className: "ol-field" },
          h("div", { className: "ol-field-label", id: "ol-auto-label" }, "自动启动", h("small", null, "打开设置页或重新配置时，如果服务还没运行就自动启动。")),
          h(
            "div",
            { className: "ol-control" },
            h(
              "div",
              { className: "ol-switch-row" },
              h(Switch, { checked: draft.autoStart, onChange: (v) => setDraft((d) => ({ ...d, autoStart: v })), label: "自动启动 Ollama 服务", disabled: isBusy }),
              h("span", null, draft.autoStart ? "已开启：启动 DSH 时自动拉起本地服务" : "已关闭：需要时手动启动服务"),
            ),
          ),
        ),
        h(
          "div",
          { className: "ol-field" },
          h("label", { className: "ol-field-label", htmlFor: "ol-engine-path" }, "Ollama 程序路径", h("small", null, "留空则自动查找插件托管目录、PATH 与常见安装位置。")),
          h(
            "div",
            { className: "ol-control" },
            h("input", {
              id: "ol-engine-path",
              className: "ol-input mono",
              value: draft.enginePath,
              placeholder: "自动检测（例如 C:\\Users\\你\\AppData\\Local\\Programs\\Ollama\\ollama.exe）",
              spellCheck: false,
              disabled: isBusy,
              onChange: (e) => setDraft((d) => ({ ...d, enginePath: e.target.value })),
            }),
          ),
        ),
        h(
          "div",
          { className: "ol-field" },
          h("label", { className: "ol-field-label", htmlFor: "ol-models-dir" }, "模型存储目录", h("small", null, "留空使用 Ollama 默认目录。修改后重启自有服务时通过 OLLAMA_MODELS 传入。")),
          h(
            "div",
            { className: "ol-control" },
            h("input", {
              id: "ol-models-dir",
              className: "ol-input mono",
              value: draft.modelsDir,
              placeholder: "默认模型目录（留空即可）",
              spellCheck: false,
              disabled: isBusy,
              onChange: (e) => setDraft((d) => ({ ...d, modelsDir: e.target.value })),
            }),
          ),
        ),
        localError ? h("div", { className: "ol-inline-error", role: "alert", style: { marginTop: "10px" } }, h(Icon, { name: "alert", size: 14 }), h("span", null, localError)) : null,
        h(
          "div",
          { className: "ol-form-actions" },
          h("span", { className: "hint" }, dirty ? "有未保存的修改" : "当前配置已保存"),
          h(
            "button",
            { type: "submit", className: "ol-btn primary", disabled: isBusy || !dirty },
            isBusy ? h(Spinner) : h(Icon, { name: "check", size: 14 }),
            isBusy ? "正在保存…" : "保存引擎设置",
          ),
        ),
      );
    }

    function EnginePanel(props) {
      const { status, busy, runAction, install, onInstallStart, onInstallCancel, onSaveEngineConfig } = props;
      const running = !!status.running;
      const starting = !!status.starting;
      const owned = !!status.owned;
      const engine = status.engine || {};
      const engineFound = !!engine.found;
      const version = status.version || engine.version || "";
      const logs = Array.isArray(status.logs) ? status.logs : [];
      const installActive = !!(install && install.active);
      const installVisible = !!(install && install.phase && install.phase !== "idle");
      const installDone = !!(install && install.phase === "done" && !install.active);
      const installFailed = !!(install && (install.phase === "error" || install.error) && !install.active);
      const installPercent = installDone ? 100 : clampPercent(install && install.percent);
      const installBytes = install ? Number(install.downloaded) || 0 : 0;
      const installTotal = install ? Number(install.total) || 0 : 0;
      const phaseLabel = install ? INSTALL_PHASES[install.phase] || install.message || "正在处理…" : "";
      const startBusy = busy === "engine-start";
      const stopBusy = busy === "engine-stop";
      const restartBusy = busy === "engine-restart";

      const info = [
        ["Ollama 版本", version || (engineFound ? "已检测到程序" : "未检测到"), version ? "mono" : ""],
        ["运行方式", running ? (owned ? "由本插件启动（可管理）" : "外部进程启动（只读状态）") : starting ? "正在启动…" : "未运行", ""],
        ["服务地址", status.endpoint || `${(status.config && status.config.host) || "127.0.0.1"}:${(status.config && status.config.port) || 11434}`, "mono"],
        ["进程 PID", status.pid ? String(status.pid) : "—", "mono"],
        ["程序位置", engineFound && engine.path ? engine.path : (status.config && status.config.enginePath) || "自动检测", "mono"],
        ["程序来源", engineFound ? ENGINE_SOURCES[engine.source] || engine.source || "自动检测" : "未找到可执行文件", ""],
      ];

      return h(
        "div",
        null,
        h(
          "section",
          { className: "ol-card" },
          h(
            "div",
            { className: "ol-card-head" },
            h(
              "div",
              null,
              h("h2", { className: "ol-card-title" }, h(Icon, { name: "server", size: 17 }), "本地 Ollama 服务"),
              h("p", { className: "ol-card-desc" }, "这里管理由插件启动的本机 Ollama 实例。若 Ollama 已由桌面应用或系统服务提前启动，插件会复用该实例，但不会擅自终止它。"),
            ),
            h(
              "span",
              { className: "ol-status-pill" },
              h("span", { className: cx("ol-dot", starting ? "busy" : running ? "ok" : engineFound ? "" : "err") }),
              starting ? "正在启动" : running ? (owned ? "运行中 · 插件托管" : "运行中 · 外部实例") : engineFound ? "已停止" : "未安装 / 未找到",
            ),
          ),
          status.lastError
            ? h("div", { className: "ol-banner error", style: { marginTop: "12px" }, role: "alert" }, h(Icon, { name: "alert", size: 15 }), h("span", null, `最近一次错误：${status.lastError}`))
            : null,
          !running && !engineFound && status.config && status.config.enginePath
            ? h(
                "div",
                { className: "ol-banner warn", style: { marginTop: "12px" } },
                h(Icon, { name: "alert", size: 15 }),
                h("span", null, `配置的路径不存在或不是有效的 Ollama 程序：${status.config.enginePath}。请修正路径，或清除路径让插件自动检测。`),
              )
            : null,
          h(
            "div",
            { className: "ol-info-grid" },
            info.map(([label, value, extra]) =>
              h("div", { key: label, className: "ol-info-item" }, h("div", { className: "l" }, label), h("div", { className: cx("v", extra) }, value)),
            ),
          ),
          h(
            "div",
            { className: "ol-engine-actions" },
            starting
              ? h("button", { type: "button", className: "ol-btn primary", disabled: true }, h(Spinner), "正在启动…")
              : running
                ? owned
                  ? [
                      h(
                        React.Fragment,
                        { key: "restart" },
                        h(
                          "button",
                          {
                            type: "button",
                            className: "ol-btn",
                            disabled: !!busy || !engineFound,
                            onClick: () => runAction("engine-restart", () => api("engine/restart", { method: "POST" }), "Ollama 服务已重启"),
                          },
                          restartBusy ? h(Spinner) : h(Icon, { name: "refresh", size: 14 }),
                          restartBusy ? "正在重启…" : "重启服务",
                        ),
                      ),
                      h(
                        "button",
                        {
                          key: "stop",
                          type: "button",
                          className: "ol-btn danger",
                          disabled: !!busy,
                          onClick: () => runAction("engine-stop", () => api("engine/stop", { method: "POST" }), "Ollama 服务已停止"),
                        },
                        stopBusy ? h(Spinner) : h(Icon, { name: "stop", size: 13 }),
                        stopBusy ? "正在停止…" : "停止服务",
                      ),
                    ]
                  : h(
                      "button",
                      { type: "button", className: "ol-btn", disabled: true, title: "外部启动的 Ollama 不受插件停止控制" },
                      h(Icon, { name: "info", size: 14 }),
                      "外部实例 · 插件不终止它",
                    )
                : h(
                    "button",
                    {
                      type: "button",
                      className: "ol-btn primary",
                      disabled: !engineFound || startBusy || !!busy,
                      onClick: () => runAction("engine-start", () => api("engine/start", { method: "POST" }), "Ollama 服务已启动"),
                    },
                    startBusy ? h(Spinner) : h(Icon, { name: "play", size: 14 }),
                    startBusy ? "正在启动…" : engineFound ? "启动服务" : "需要先安装 Ollama",
                  ),
            h("button", { type: "button", className: "ol-btn ghost", disabled: !running && !starting, onClick: () => props.refreshStatus && props.refreshStatus() }, h(Icon, { name: "refresh", size: 14 }), "刷新状态"),
          ),
          running && !owned
            ? h(
                "p",
                { className: "ol-small ol-muted", style: { margin: "11px 2px 0" } },
                "如需停止外部实例，请在系统托盘退出 Ollama，或结束后台进程后回到这里刷新状态。",
              )
            : null,
          !engineFound
            ? h(
                "p",
                { className: "ol-small ol-muted", style: { margin: "11px 2px 0" } },
                "没有检测到 Ollama。可以直接在下方一键下载官方 Windows x64 运行时，或安装官方 Ollama 后在「Ollama 程序路径」中指定可执行文件。",
              )
            : null,
        ),
        h(
          "section",
          { className: "ol-card" },
          h(
            "div",
            { className: "ol-card-head" },
            h(
              "div",
              null,
              h("h2", { className: "ol-card-title" }, h(Icon, { name: "rocket", size: 17 }), "Ollama 运行时下载"),
              h("p", { className: "ol-card-desc" }, "从 GitHub 上 Ollama 官方发布页获取最新版 Windows x64 压缩包，校验后在插件数据目录中解压并启动。下载期间请保持网络畅通，无需管理员权限。"),
            ),
            installVisible ? h(Badge, { tone: installDone ? "ok" : installFailed ? "err" : "accent" }, installDone ? "安装完成" : installFailed ? "安装失败" : "进行中") : null,
          ),
          installVisible
            ? h(
                "div",
                { className: cx("ol-progress", installDone && "ok", installFailed && "err"), style: { marginTop: "12px" }, role: "status", "aria-live": "polite" },
                h(
                  "div",
                  { className: "ol-progress-top" },
                  h("span", null, installActive ? h(Spinner, { size: 12 }) : null, installActive ? " " : null, installActive ? phaseLabel : installDone ? install.message || "Ollama 运行时安装完成" : phaseLabel),
                  h("span", null, installPercent > 0 ? `${installPercent}%${installTotal > 0 ? ` · ${formatBytes(installBytes)} / ${formatBytes(installTotal)}` : ""}` : ""),
                ),
                h(
                  "div",
                  { className: "ol-progress-track", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": installPercent },
                  h("div", { className: "ol-progress-fill", style: { width: `${installActive && installPercent === 0 ? 8 : installPercent}%` } }),
                ),
                install.version ? h("div", { className: "ol-progress-sub" }, `目标版本：${install.version}`) : null,
                !installActive && install.message && !installDone && !installFailed ? h("div", { className: "ol-progress-sub" }, install.message) : null,
                installFailed && install.error ? h("div", { className: "ol-inline-error", role: "alert" }, h(Icon, { name: "alert", size: 14 }), h("span", null, install.error)) : null,
                installFailed && install.message && install.message !== install.error ? h("div", { className: "ol-small ol-muted", style: { marginTop: "6px" } }, install.message) : null,
              )
            : null,
          h(
            "div",
            { className: "ol-engine-actions" },
            installActive
              ? h("button", { type: "button", className: "ol-btn danger", onClick: onInstallCancel }, h(Icon, { name: "stop", size: 13 }), "取消安装")
              : h(
                  "button",
                  { type: "button", className: engineFound ? "ol-btn" : "ol-btn teal", disabled: busy === "engine-install" || starting, onClick: onInstallStart },
                  busy === "engine-install" ? h(Spinner) : h(Icon, { name: "download", size: 14 }),
                  busy === "engine-install" ? "正在准备下载…" : engineFound ? "下载或更新官方运行时" : "一键下载并安装 Ollama",
                ),
            h("span", { className: "ol-small ol-muted", style: { alignSelf: "center" } }, "也可以直接安装官方 Ollama 桌面版，插件会自动检测。"),
          ),
        ),
        h(
          "section",
          { className: "ol-card" },
          h(
            "div",
            { className: "ol-card-head" },
            h(
              "div",
              null,
              h("h2", { className: "ol-card-title" }, h(Icon, { name: "sliders", size: 17 }), "引擎设置"),
              h("p", { className: "ol-card-desc" }, "修改端口、程序路径或模型目录后保存。如果服务由插件启动且正在运行，相关变更会自动重启服务以生效。"),
            ),
          ),
          h(
            "div",
            { style: { marginTop: "8px" } },
            h(EngineForm, { config: status.config || {}, busy, onSave: onSaveEngineConfig }),
          ),
        ),
        h(
          "section",
          { className: "ol-card" },
          h(
            "div",
            { className: "ol-card-head" },
            h(
              "div",
              null,
              h("h2", { className: "ol-card-title" }, h(Icon, { name: "edit", size: 17 }), "运行日志"),
              h("p", { className: "ol-card-desc" }, "仅收集由插件启动的 Ollama 进程最近输出，方便排查启动失败或端口占用问题。"),
            ),
            logs.length ? h(CopyButton, { text: logs.join("\n") }) : null,
          ),
          logs.length
            ? h("pre", { className: "ol-log", tabIndex: 0, "aria-label": "Ollama 运行日志" }, logs.join("\n"))
            : h("p", { className: "ol-small ol-muted", style: { margin: "10px 0 0" } }, starting ? "正在等待 Ollama 输出…" : "暂无日志。启动由插件托管的 Ollama 实例后，这里会显示运行输出。"),
        ),
      );
    }

    /* ------------------------------------------------------------------ */
    /* Settings: generation defaults & GitHub self-update                  */
    /* ------------------------------------------------------------------ */

    function GenerationForm({ config, models, busy, onSave }) {
      const pick = (c) => ({
        keepAlive: String((c && c.keepAlive) || "5m"),
        numCtx: String((c && c.numCtx) || 8192),
        temperature: String(c && c.temperature !== undefined ? c.temperature : 0.7),
        topP: String(c && c.topP !== undefined ? c.topP : 0.9),
        maxTokens: String(c && c.maxTokens !== undefined ? c.maxTokens : 0),
        thinkMode: (c && c.thinkMode) || "auto",
        defaultModel: String((c && c.defaultModel) || ""),
      });
      const [draft, setDraft] = useState(() => pick(config));
      const [localError, setLocalError] = useState("");
      const sig = [config && config.keepAlive, config && config.numCtx, config && config.temperature, config && config.topP, config && config.maxTokens, config && config.thinkMode, config && config.defaultModel];
      useEffect(() => {
        setDraft(pick(config));
      }, sig);
      const isBusy = busy === "chat-config-save";
      const chatModels = (models || []).filter((m) => m.chatCapable);
      const saved = pick(config);
      const dirty = Object.keys(saved).some((k) => String(saved[k]) !== String(draft[k]));

      async function submit(event) {
        event.preventDefault();
        const numCtx = Number(draft.numCtx);
        const temperature = Number(draft.temperature);
        const topP = Number(draft.topP);
        const maxTokens = Number(draft.maxTokens);
        if (!/^(0|-?[1-9]\d*(s|m|h)?|0s)$/.test(draft.keepAlive.trim())) {
          setLocalError("保活时长格式无效，请使用 5m、30m、1h、0 或 -1 这样的值。");
          return;
        }
        if (!Number.isInteger(numCtx) || numCtx < 512 || numCtx > 131072) {
          setLocalError("上下文长度必须是 512 到 131072 之间的整数。");
          return;
        }
        if (!Number.isFinite(temperature) || temperature < 0 || temperature > 2) {
          setLocalError("温度必须在 0 到 2 之间。");
          return;
        }
        if (!Number.isFinite(topP) || topP < 0.01 || topP > 1) {
          setLocalError("Top P 必须在 0.01 到 1 之间。");
          return;
        }
        if (!Number.isInteger(maxTokens) || maxTokens < 0 || maxTokens > 131072) {
          setLocalError("最大输出长度必须是 0 到 131072 之间的整数。0 表示不额外限制。");
          return;
        }
        setLocalError("");
        const res = await onSave({
          keepAlive: draft.keepAlive.trim(),
          numCtx,
          temperature,
          topP,
          maxTokens,
          thinkMode: draft.thinkMode,
          defaultModel: draft.defaultModel,
        });
        if (!res) setLocalError("保存失败，请查看上方提示。");
      }

      const temperatureNumber = Number(draft.temperature);
      const topPNumber = Number(draft.topP);

      return h(
        "form",
        { className: "ol-form-grid", onSubmit: submit },
        h(
          "div",
          { className: "ol-field" },
          h("label", { className: "ol-field-label", htmlFor: "ol-default-model" }, "默认对话模型", h("small", null, "打开对话页时优先选中该模型。没有安装的模型不会出现在候选里。")),
          h(
            "div",
            { className: "ol-control" },
            h(
              "select",
              { id: "ol-default-model", className: "ol-select", value: draft.defaultModel, disabled: isBusy, onChange: (e) => setDraft((d) => ({ ...d, defaultModel: e.target.value })) },
              h("option", { value: "" }, "不指定（自动选择第一个可用模型）"),
              draft.defaultModel && !chatModels.some((m) => m.id === draft.defaultModel)
                ? h("option", { value: draft.defaultModel }, `${draft.defaultModel}（当前未安装）`)
                : null,
              chatModels.map((m) => h("option", { key: m.id, value: m.id }, m.name || m.id)),
            ),
          ),
        ),
        h(
          "div",
          { className: "ol-field" },
          h("div", { className: "ol-field-label" }, "模型思考模式", h("small", null, "自动：由模型自行决定；开启：尽可能返回思考过程；关闭：不请求思考。仅对支持思考的模型生效。")),
          h(
            "div",
            { className: "ol-control", style: { maxWidth: "230px" } },
            h(
              "select",
              { className: "ol-select", "aria-label": "默认思考模式", value: draft.thinkMode, disabled: isBusy, onChange: (e) => setDraft((d) => ({ ...d, thinkMode: e.target.value })) },
              h("option", { value: "auto" }, "自动（推荐）"),
              h("option", { value: "on" }, "开启思考"),
              h("option", { value: "off" }, "关闭思考"),
            ),
          ),
        ),
        h(
          "div",
          { className: "ol-field" },
          h("label", { className: "ol-field-label", htmlFor: "ol-numctx" }, "上下文窗口", h("small", null, "num_ctx：一次请求可见的最大上下文 token 数。越大越占内存，请按显存调整。")),
          h(
            "div",
            { className: "ol-control", style: { maxWidth: "190px" } },
            h("input", {
              id: "ol-numctx",
              className: "ol-input mono",
              type: "number",
              min: 512,
              max: 131072,
              step: 512,
              value: draft.numCtx,
              disabled: isBusy,
              onChange: (e) => setDraft((d) => ({ ...d, numCtx: e.target.value })),
            }),
          ),
        ),
        h(
          "div",
          { className: "ol-field" },
          h("div", { className: "ol-field-label" }, "采样温度", h("small", null, "temperature：值越高回答越发散，越低越稳定。知识问答可从 0.3–0.7 开始尝试。")),
          h(
            "div",
            { className: "ol-control" },
            h(
              "div",
              { className: "ol-range-row" },
              h("input", {
                type: "range",
                min: 0,
                max: 2,
                step: 0.05,
                value: Number.isFinite(temperatureNumber) ? Math.max(0, Math.min(2, temperatureNumber)) : 0.7,
                "aria-label": "采样温度滑块",
                disabled: isBusy,
                onChange: (e) => setDraft((d) => ({ ...d, temperature: e.target.value })),
              }),
              h("input", {
                className: "ol-input mono ol-range-value",
                type: "number",
                min: 0,
                max: 2,
                step: 0.05,
                value: draft.temperature,
                "aria-label": "采样温度数值",
                disabled: isBusy,
                onChange: (e) => setDraft((d) => ({ ...d, temperature: e.target.value })),
              }),
            ),
          ),
        ),
        h(
          "div",
          { className: "ol-field" },
          h("div", { className: "ol-field-label" }, "核采样 Top P", h("small", null, "top_p：只从累积概率达到该阈值的最小候选集合中采样。通常保持在 0.9 左右。")),
          h(
            "div",
            { className: "ol-control" },
            h(
              "div",
              { className: "ol-range-row" },
              h("input", {
                type: "range",
                min: 0.01,
                max: 1,
                step: 0.01,
                value: Number.isFinite(topPNumber) ? Math.max(0.01, Math.min(1, topPNumber)) : 0.9,
                "aria-label": "Top P 滑块",
                disabled: isBusy,
                onChange: (e) => setDraft((d) => ({ ...d, topP: e.target.value })),
              }),
              h("input", {
                className: "ol-input mono ol-range-value",
                type: "number",
                min: 0.01,
                max: 1,
                step: 0.01,
                value: draft.topP,
                "aria-label": "Top P 数值",
                disabled: isBusy,
                onChange: (e) => setDraft((d) => ({ ...d, topP: e.target.value })),
              }),
            ),
          ),
        ),
        h(
          "div",
          { className: "ol-field" },
          h("label", { className: "ol-field-label", htmlFor: "ol-max-tokens" }, "最大输出长度", h("small", null, "num_predict：限制单次回复生成的 token 数。0 表示不额外限制，由模型自然停止。")),
          h(
            "div",
            { className: "ol-control", style: { maxWidth: "190px" } },
            h("input", {
              id: "ol-max-tokens",
              className: "ol-input mono",
              type: "number",
              min: 0,
              max: 131072,
              step: 256,
              value: draft.maxTokens,
              disabled: isBusy,
              onChange: (e) => setDraft((d) => ({ ...d, maxTokens: e.target.value })),
            }),
          ),
        ),
        h(
          "div",
          { className: "ol-field" },
          h("label", { className: "ol-field-label", htmlFor: "ol-keepalive" }, "模型显存保活", h("small", null, "keep_alive：请求结束后模型在内存中保留的时长，如 5m、1h。0 表示回复后立即卸载；-1 表示常驻。")),
          h(
            "div",
            { className: "ol-control", style: { maxWidth: "190px" } },
            h("input", {
              id: "ol-keepalive",
              className: "ol-input mono",
              value: draft.keepAlive,
              placeholder: "5m",
              spellCheck: false,
              disabled: isBusy,
              onChange: (e) => setDraft((d) => ({ ...d, keepAlive: e.target.value })),
            }),
          ),
        ),
        localError ? h("div", { className: "ol-inline-error", role: "alert", style: { marginTop: "10px" } }, h(Icon, { name: "alert", size: 14 }), h("span", null, localError)) : null,
        h(
          "div",
          { className: "ol-form-actions" },
          h("span", { className: "hint" }, dirty ? "修改将在保存后应用到新对话" : "当前参数已保存"),
          h(
            "button",
            { type: "button", className: "ol-btn", disabled: isBusy || !dirty, onClick: () => setDraft(pick(config)) },
            "还原修改",
          ),
          h(
            "button",
            { type: "submit", className: "ol-btn primary", disabled: isBusy || !dirty },
            isBusy ? h(Spinner) : h(Icon, { name: "check", size: 14 }),
            isBusy ? "正在保存…" : "保存生成参数",
          ),
        ),
      );
    }

    function UpdatePanel({ config, version, onSaveConfig, notify }) {
      const [repo, setRepo] = useState(String((config && config.updateRepo) || ""));
      const [ref, setRef] = useState(String((config && config.updateRef) || ""));
      const savedRepo = config && config.updateRepo;
      const savedRef = config && config.updateRef;
      useEffect(() => {
        setRepo(String(savedRepo || ""));
        setRef(String(savedRef || ""));
      }, [savedRepo, savedRef]);
      const [checking, setChecking] = useState(false);
      const [applying, setApplying] = useState(false);
      const [result, setResult] = useState(null);
      const [error, setError] = useState("");
      const [applied, setApplied] = useState(null);
      const mounted = useRef(true);
      useEffect(() => () => { mounted.current = false; }, []);
      const dirty = repo !== String(savedRepo || "") || ref !== String(savedRef || "");

      async function check() {
        if (checking || applying) return;
        setChecking(true);
        setError("");
        setResult(null);
        setApplied(null);
        try {
          const saved = await onSaveConfig({ updateRepo: repo.trim(), updateRef: ref.trim() }, { silent: true });
          if (!saved) throw new Error("更新源设置保存失败，请稍后重试。");
          const res = await api("update/check");
          if (!mounted.current) return;
          if (res && res.ok === false) {
            setError(res.error || res.summary || "检查更新失败");
          } else {
            setResult(res);
            if (res.available) notify("info", "检查完成：发现可用更新。");
            else notify("ok", "检查完成：当前已是最新版本。");
          }
        } catch (err) {
          if (mounted.current) setError(errorMessage(err, "检查更新失败"));
        } finally {
          if (mounted.current) setChecking(false);
        }
      }

      async function apply() {
        if (checking || applying) return;
        setApplying(true);
        setError("");
        try {
          const res = await api("update/apply", { method: "POST" });
          if (!mounted.current) return;
          if (res && res.updated) {
            setApplied(res);
            notify("ok", "更新文件已写入插件目录，重启 DeepSeek Harness 后生效。");
          } else if (res && res.upToDate) {
            setResult((prev) => (prev ? { ...prev, available: false, summary: res.message || "当前已是最新版本" } : prev));
            notify("ok", res.message || "当前已是最新版本。");
          } else {
            setResult((prev) => (prev ? { ...prev, summary: res.message || prev.summary } : prev));
            notify("info", (res && res.message) || "没有需要写入的更改。");
          }
        } catch (err) {
          if (mounted.current) {
            const msg = errorMessage(err, "更新失败");
            setError(msg);
            notify("error", msg);
          }
        } finally {
          if (mounted.current) setApplying(false);
        }
      }

      const repoUrl = (result && result.repoUrl) || (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo.trim()) ? `https://github.com/${repo.trim()}` : "");

      return h(
        "section",
        { className: "ol-card" },
        h(
          "div",
          { className: "ol-card-head" },
          h(
            "div",
            null,
            h("h2", { className: "ol-card-title" }, h(Icon, { name: "refresh", size: 17 }), "在线更新"),
            h("p", { className: "ol-card-desc" }, "填写发布此插件的 GitHub 仓库，检查远端新版本或新提交，并只下载有变化的文件。更新会先备份当前插件；写入后需要重启 DeepSeek Harness 才会加载新代码。"),
          ),
          h(Badge, { tone: "accent" }, `当前 v${version || "?"}`),
        ),
        h(
          "div",
          { className: "ol-form-grid", style: { marginTop: "8px" } },
          h(
            "div",
            { className: "ol-field" },
            h("label", { className: "ol-field-label", htmlFor: "ol-update-repo" }, "GitHub 仓库", h("small", null, "支持 owner/repo、https://github.com/owner/repo 或 SSH 形式。仓库根目录需要包含本插件的 package.json。")),
            h(
              "div",
              { className: "ol-control" },
              h("input", {
                id: "ol-update-repo",
                className: "ol-input mono",
                value: repo,
                placeholder: "owner/repo",
                spellCheck: false,
                autoCapitalize: "off",
                disabled: checking || applying,
                onChange: (e) => { setRepo(e.target.value); setError(""); },
              }),
            ),
          ),
          h(
            "div",
            { className: "ol-field" },
            h("label", { className: "ol-field-label", htmlFor: "ol-update-ref" }, "分支或标签", h("small", null, "留空使用仓库默认分支。也可填写固定分支名、标签名或提交 SHA。")),
            h(
              "div",
              { className: "ol-control" },
              h("input", {
                id: "ol-update-ref",
                className: "ol-input mono",
                value: ref,
                placeholder: "留空 = 默认分支（例如 main）",
                spellCheck: false,
                autoCapitalize: "off",
                disabled: checking || applying,
                onChange: (e) => { setRef(e.target.value); setError(""); },
              }),
            ),
          ),
        ),
        h(
          "div",
          { className: "ol-engine-actions" },
          h(
            "button",
            { type: "button", className: "ol-btn primary", disabled: checking || applying || !repo.trim(), onClick: check },
            checking ? h(Spinner) : h(Icon, { name: "refresh", size: 14 }),
            checking ? "正在检查更新…" : "检查更新",
          ),
          repoUrl ? h("a", { className: "ol-btn ghost", href: repoUrl, target: "_blank", rel: "noopener noreferrer" }, h(Icon, { name: "external", size: 13 }), "打开仓库") : null,
          h("span", { className: "ol-small ol-muted", style: { alignSelf: "center" } }, dirty ? "检查时会自动保存仓库设置" : "检查通过 GitHub API 访问，网络不可达时会报错"),
        ),
        error
          ? h("div", { className: "ol-banner error", style: { marginTop: "12px" }, role: "alert" }, h(Icon, { name: "alert", size: 15 }), h("div", null, h("div", null, "更新检查 / 应用未完成"), h("div", { className: "ol-small", style: { marginTop: "2px" } }, error)))
          : null,
        result
          ? h(
              "div",
              { className: "ol-update-result" },
              h(
                "div",
                { className: cx("ol-banner", result.available ? "ok" : "info"), role: "status" },
                h(Icon, { name: result.available ? "rocket" : "check", size: 16 }),
                h(
                  "div",
                  { style: { minWidth: 0 } },
                  h("b", null, result.available ? (result.remoteVersion === version ? "发现新的代码提交" : `发现新版本 v${result.remoteVersion}`) : "当前已是最新版本"),
                  h("div", { className: "ol-small ol-muted", style: { marginTop: "2px" } }, result.summary || (result.available ? "有新更新可安装。" : "本机版本与远端一致。")),
                ),
              ),
              h(
                "div",
                { className: "ol-update-meta" },
                h("div", null, h("b", null, "远端版本 "), `v${result.remoteVersion || "?"}`, result.branch ? ` · 分支 ${result.branch}` : "", result.sha ? ` · 提交 ` : "", result.sha ? h("code", { className: "ol-inline-code" }, String(result.sha).slice(0, 10)) : null),
                h("div", null, `本机版本 v${version || "?"}。更新只覆盖插件代码，保留 ${"{dataDir}"} 中的配置、下载缓存和模型数据。`),
              ),
              applied
                ? h(
                    "div",
                    { className: "ol-restart-note", role: "status" },
                    h(Icon, { name: "info", size: 16 }),
                    h(
                      "div",
                      { style: { minWidth: 0 } },
                      h("b", null, "新版本文件已就位，等待重启"),
                      h("div", { style: { marginTop: "3px" } }, applied.message || "请重启 DeepSeek Harness 以加载更新后的插件。"),
                      applied.backupDir ? h("div", { className: "ol-small ol-muted ol-break", style: { marginTop: "4px" } }, `更新前备份：${applied.backupDir}`) : null,
                    ),
                  )
                : result.available
                  ? h(
                      "div",
                      { className: "ol-update-actions" },
                      h(
                        "button",
                        { type: "button", className: "ol-btn teal", disabled: applying || checking, onClick: apply },
                        applying ? h(Spinner) : h(Icon, { name: "download", size: 14 }),
                        applying ? "正在下载并写入更新…" : "下载并安装更新",
                      ),
                      h("span", { className: "ol-small ol-muted" }, "只下载有变化的文件；同版本同提交不会重复安装。"),
                    )
                  : null,
            )
          : null,
      );
    }

    function SettingsPanel(props) {
      const { status, models, busy, onSaveChatConfig, onSaveUpdateConfig, notify } = props;
      const version = (status.plugin && status.plugin.version) || status.versionPlugin || "";
      return h(
        "div",
        null,
        h(
          "section",
          { className: "ol-card" },
          h(
            "div",
            { className: "ol-card-head" },
            h(
              "div",
              null,
              h("h2", { className: "ol-card-title" }, h(Icon, { name: "sliders", size: 17 }), "默认对话参数"),
              h("p", { className: "ol-card-desc" }, "这些是本插件作为 DSH 模型提供方时的默认采样参数。单个会话也可以通过模型选项覆盖温度和最大输出长度。"),
            ),
            h(Badge, { tone: "ok" }, "保存后立即生效"),
          ),
          h(
            "div",
            { style: { marginTop: "8px" } },
            h(GenerationForm, { config: status.config || {}, models, busy, onSave: onSaveChatConfig }),
          ),
        ),
        h(
          "div",
          { style: { marginTop: "12px" } },
          h(UpdatePanel, { config: status.config || {}, version, onSaveConfig: onSaveUpdateConfig, notify }),
        ),
      );
    }

    /* ------------------------------------------------------------------ */
    /* Root application: state, polling, actions, tabs, toasts             */
    /* ------------------------------------------------------------------ */

    const TABS = [
      { id: "chat", label: "对话", icon: "message" },
      { id: "models", label: "模型", icon: "box" },
      { id: "engine", label: "引擎", icon: "server" },
      { id: "settings", label: "设置", icon: "sliders" },
    ];

    function App() {
      const [status, setStatus] = useState(null);
      const [statusError, setStatusError] = useState("");
      const [models, setModels] = useState([]);
      const [modelsLoading, setModelsLoading] = useState(false);
      const [modelsWarning, setModelsWarning] = useState("");
      const [tab, setTab] = useState("chat");
      const [busy, setBusy] = useState("");
      const [toasts, setToasts] = useState([]);
      const [install, setInstall] = useState(null);
      const [selectedModel, setSelectedModel] = useState("");
      const [chatActivity, setChatActivity] = useState({ streaming: false, unloadModel: null });
      const [chatInstance, setChatInstance] = useState(0);
      const runningRef = useRef(false);
      const toastSeq = useRef(0);
      const toastTimers = useRef(new Map());
      const mountedRef = useRef(true);

      const dismissToast = useCallback((id) => {
        const timer = toastTimers.current.get(id);
        if (timer) {
          clearTimeout(timer);
          toastTimers.current.delete(id);
        }
        setToasts((list) => list.filter((t) => t.id !== id));
      }, []);

      const notify = useCallback(
        (type, text) => {
          if (!text) return;
          const id = ++toastSeq.current;
          const tone = type === "error" ? "error" : type === "warn" || type === "warning" ? "warn" : type === "info" ? "info" : "success";
          setToasts((list) => [...list.slice(-3), { id, tone, text: String(text) }]);
          const timer = setTimeout(() => dismissToast(id), tone === "error" ? 6500 : 3600);
          toastTimers.current.set(id, timer);
        },
        [dismissToast],
      );

      useEffect(() => {
        mountedRef.current = true;
        return () => {
          mountedRef.current = false;
          for (const timer of toastTimers.current.values()) clearTimeout(timer);
          toastTimers.current.clear();
        };
      }, []);

      const refreshStatus = useCallback(async () => {
        try {
          const res = await api("status");
          if (mountedRef.current) {
            applyStatusRef.current(res);
            setStatusError("");
          }
          return res;
        } catch (err) {
          if (mountedRef.current) setStatusError(errorMessage(err, "无法连接本地插件服务"));
          return null;
        }
      }, []);

      const refreshModels = useCallback(async () => {
        setModelsLoading(true);
        try {
          const res = await api("models");
          if (!mountedRef.current) return null;
          const list = Array.isArray(res && res.models) ? res.models : [];
          setModels(list);
          setModelsWarning((res && (res.warning || res.error)) || "");
          return res;
        } catch (err) {
          if (mountedRef.current) setModelsWarning(errorMessage(err, "无法读取模型列表"));
          return null;
        } finally {
          if (mountedRef.current) setModelsLoading(false);
        }
      }, []);

      const applyStatus = useCallback(
        (res) => {
          if (!res || typeof res !== "object") return;
          const clean = { ...res };
          if (clean.ok === true) delete clean.ok;
          setStatus((prev) => {
            const base = prev || {};
            const next = { ...base, ...clean };
            if (!clean.config && base.config) next.config = base.config;
            if (!clean.plugin && base.plugin) next.plugin = base.plugin;
            return next;
          });
          if (typeof res.running === "boolean" && res.running !== runningRef.current) {
            runningRef.current = res.running;
            if (res.running) {
              void refreshModels();
            } else {
              setModels([]);
              setModelsWarning("");
            }
          }
        },
        [refreshModels],
      );
      const applyStatusRef = useRef(applyStatus);
      useEffect(() => {
        applyStatusRef.current = applyStatus;
      }, [applyStatus]);

      useEffect(() => {
        let alive = true;
        let timer = null;
        const tick = async () => {
          await refreshStatus();
          if (alive) timer = setTimeout(tick, 2500);
        };
        void tick();
        return () => {
          alive = false;
          if (timer) clearTimeout(timer);
        };
      }, [refreshStatus]);

      useEffect(() => {
        let alive = true;
        api("engine/install/status")
          .then((res) => {
            if (alive && res && res.install) setInstall(res.install);
          })
          .catch(() => {});
        return () => {
          alive = false;
        };
      }, []);

      useEffect(() => {
        if (!install || !install.active) return undefined;
        let alive = true;
        const timer = setInterval(async () => {
          try {
            const res = await api("engine/install/status");
            if (!alive) return;
            const next = res && res.install;
            if (!next) return;
            setInstall(next);
            if (!next.active) {
              clearInterval(timer);
              if (next.phase === "done") {
                notify("ok", next.message || "Ollama 运行时安装完成。");
                void refreshStatus();
              } else if (next.phase === "error") {
                notify("error", next.error || next.message || "Ollama 运行时安装失败。");
              } else {
                notify("info", next.message || "安装已取消。");
              }
            }
          } catch (err) {
            if (!alive) return;
            clearInterval(timer);
            const msg = errorMessage(err, "读取安装进度失败");
            setInstall((prev) => (prev ? { ...prev, active: false, phase: "error", error: msg } : prev));
            notify("error", msg);
          }
        }, 800);
        return () => {
          alive = false;
          clearInterval(timer);
        };
      }, [install && install.active, notify, refreshStatus]);

      const runAction = useCallback(
        async (key, fn, successMessage) => {
          setBusy(key);
          try {
            const res = await fn();
            if (res && typeof res === "object") {
              if ("running" in res || "installed" in res || "engineInfo" in res || "lastError" in res) applyStatusRef.current(res);
              if (res.warning) notify("warn", res.warning);
            }
            if (successMessage) notify("info", typeof successMessage === "function" ? successMessage(res) : successMessage);
            return res || {};
          } catch (err) {
            notify("error", errorMessage(err));
            return null;
          } finally {
            setBusy((cur) => (cur === key ? "" : cur));
          }
        },
        [notify],
      );

      const onSaveEngineConfig = useCallback(
        (patch) => runAction("engine-config-save", () => api("config", { method: "POST", body: patch }), "引擎设置已保存"),
        [runAction],
      );
      const onSaveChatConfig = useCallback(
        (patch) => runAction("chat-config-save", () => api("config", { method: "POST", body: patch }), "对话参数已保存"),
        [runAction],
      );
      const onSaveUpdateConfig = useCallback(
        (patch, options) =>
          runAction(
            "update-config-save",
            () => api("config", { method: "POST", body: patch }),
            options && options.silent ? "" : "更新源设置已保存",
          ),
        [runAction],
      );

      async function onInstallStart() {
        setBusy("engine-install");
        try {
          const res = await api("engine/install", { method: "POST" });
          if (res && res.install) {
            setInstall(res.install);
            notify("info", "已开始下载 Ollama 官方运行时，请保持网络畅通。");
          } else if (mountedRef.current) {
            notify("info", (res && res.message) || "安装请求已提交。");
          }
        } catch (err) {
          notify("error", errorMessage(err, "无法开始安装"));
        } finally {
          setBusy((cur) => (cur === "engine-install" ? "" : cur));
        }
      }

      async function onInstallCancel() {
        try {
          const res = await api("engine/install/cancel", { method: "POST" });
          if (res && res.install) setInstall(res.install);
          else setInstall((prev) => (prev ? { ...prev, active: false, phase: "idle", message: "正在取消安装…" } : prev));
          notify("info", "正在取消安装并清理临时文件…");
        } catch (err) {
          notify("error", errorMessage(err, "取消安装失败"));
        }
      }

      async function onTargetPrepare() {
        setBusy("target-prepare");
        try {
          const res = await api("target/prepare", { method: "POST" });
          if (res && res.target) {
            setStatus((prev) => ({ ...(prev || {}), target: res.target }));
          }
          notify("info", "已开始准备 Qwen3.5-4B；下载和加载进度会显示在顶部状态栏。");
          void refreshStatus();
        } catch (err) {
          notify("error", errorMessage(err, "无法启动目标模型"));
        } finally {
          setBusy((cur) => (cur === "target-prepare" ? "" : cur));
        }
      }

      const running = !!(status && status.running);
      const config = (status && status.config) || {};

      useEffect(() => {
        const chatModels = models.filter((m) => m.chatCapable);
        if (!chatModels.length) {
          if (selectedModel) setSelectedModel("");
          return;
        }
        if (selectedModel && chatModels.some((m) => m.id === selectedModel)) return;
        const preferred = config.defaultModel;
        setSelectedModel(chatModels.some((m) => m.id === preferred) ? preferred : chatModels[0].id);
      }, [models, selectedModel, config.defaultModel]);

      useEffect(() => {
        if (tab === "models" && running) void refreshModels();
      }, [tab, running, refreshModels]);

      useEffect(() => {
        if (running && status && status.target && status.target.ready) void refreshModels();
      }, [running, status && status.target && status.target.ready, refreshModels]);

      const closeChat = useCallback(async () => {
        const model = chatActivity.unloadModel;
        setChatInstance((n) => n + 1);
        setChatActivity({ streaming: false, unloadModel: null });
        if (!model) return;
        try {
          await api("unload", { method: "POST", body: { model } });
          notify("info", `已结束对话，并尝试卸载模型 ${model}。`);
        } catch (err) {
          notify("warn", `已结束对话，但卸载模型失败：${errorMessage(err)}`);
        }
      }, [chatActivity.unloadModel, notify]);

      const headerVersion = (status && (status.version || (status.engine && status.engine.version))) || "";
      const endpoint = status && status.endpoint ? status.endpoint : `${config.host || "127.0.0.1"}:${config.port || 11434}`;
      const engineFound = !!(status && status.engine && status.engine.found);
      const chatModels = models.filter((m) => m.chatCapable);

      return h(
        React.Fragment,
        null,
        h("style", { "data-plugin-style": "dsh-ollama-local" }, CSS),
        h(
          "div",
          { className: "ol-root" },
          !status && !statusError
            ? h(
                "div",
                { className: "ol-loading", role: "status" },
                h(Spinner, { size: 18 }),
                h("span", null, "正在连接本地 Ollama 插件…"),
              )
            : !status
              ? h(
                  "div",
                  { className: "ol-fatal" },
                  h("div", { className: "ol-fatal-icon" }, h(Icon, { name: "alert", size: 24 })),
                  h("h2", null, "无法读取本地插件状态"),
                  h("p", null, statusError || "插件后台尚未就绪。请稍后重试。"),
                  h("button", { type: "button", className: "ol-btn primary", onClick: () => void refreshStatus() }, h(Icon, { name: "refresh", size: 14 }), "重试连接"),
                )
              : h(
                  React.Fragment,
                  null,
                  h(
                    "header",
                    { className: "ol-header" },
                    h(
                      "div",
                      { className: "ol-head-main" },
                      h(
                        "div",
                        { className: "ol-logo", "aria-hidden": "true" },
                        h(Icon, { name: "box", size: 26 }),
                      ),
                      h(
                        "div",
                        null,
                        h(
                          "h1",
                          null,
                          "Ollama 本地模型",
                          h("span", { className: "ol-pair" }, "Native · Local-first · Streaming"),
                        ),
                        h(
                          "p",
                          { className: "ol-sub" },
                          "在 DSH 里直接拉取、管理并运行本机 Ollama 模型。对话通过本地 HTTP 接口流式生成，不依赖云端 API Key。",
                          headerVersion ? h("span", { className: "ol-mono-inline" }, `v${headerVersion}`) : null,
                        ),
                      ),
                    ),
                    h(
                      "div",
                      { className: "ol-head-actions" },
                      h(
                        "div",
                        { className: "ol-statusbox" },
                        h(
                          "div",
                          { className: "ol-statusbox-top" },
                          h("span", { className: cx("ol-dot", status.starting ? "busy" : running ? "ok" : engineFound ? "" : "err") }),
                          h("span", { className: "label" }, status.starting ? "正在启动本地服务…" : running ? (status.owned ? "服务运行中 · 插件托管" : "服务运行中 · 外部实例") : engineFound ? "服务已停止" : "尚未检测到 Ollama"),
                        ),
                        h("div", { className: "ol-statusbox-meta" }, h("code", null, endpoint), headerVersion ? h("span", null, `Ollama ${headerVersion}`) : null),
                      ),
                      h(
                        "button",
                        {
                          type: "button",
                          className: "ol-btn",
                          onClick: async () => {
                            const res = await refreshStatus();
                            if (res && res.running) {
                              await refreshModels();
                              notify("ok", "已刷新服务与模型列表。");
                            } else if (res) {
                              notify("info", "已刷新服务状态。");
                            }
                          },
                        },
                        h(Icon, { name: "refresh", size: 14 }),
                        "刷新",
                      ),
                    ),
                  ),
                  statusError ? h("div", { className: "ol-banner error", style: { marginBottom: "12px" }, role: "alert" }, h(Icon, { name: "alert", size: 15 }), h("div", null, `无法连接插件服务：${statusError}。当前显示的是最近一次已知状态。`)) : null,
                  status.configError ? h("div", { className: "ol-banner warn", style: { marginBottom: "12px" } }, h(Icon, { name: "alert", size: 15 }), h("div", null, `配置文件读取异常，当前使用默认值：${status.configError}`)) : null,
                  h(TargetBanner, { target: status.target, owned: !!status.owned, running, busy, onPrepare: onTargetPrepare }),
                  h(
                    "div",
                    { className: "ol-tabs", role: "tablist", "aria-label": "Ollama 插件功能" },
                    TABS.map((item) => {
                      const active = tab === item.id;
                      const extra = item.id === "models" && models.length ? h("span", { className: "ol-tab-count" }, models.length) : null;
                      return h(
                        "button",
                        {
                          key: item.id,
                          type: "button",
                          role: "tab",
                          id: `ol-tab-${item.id}`,
                          "aria-selected": active,
                          "aria-controls": `ol-pane-${item.id}`,
                          tabIndex: active ? 0 : -1,
                          className: cx("ol-tab", active && "active"),
                          onClick: () => setTab(item.id),
                          onKeyDown: (e) => {
                            if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
                            e.preventDefault();
                            const index = TABS.findIndex((t) => t.id === tab);
                            const delta = e.key === "ArrowRight" ? 1 : -1;
                            const next = TABS[(index + delta + TABS.length) % TABS.length];
                            setTab(next.id);
                            setTimeout(() => document.getElementById(`ol-tab-${next.id}`)?.focus(), 0);
                          },
                        },
                        h(Icon, { name: item.icon, size: 16 }),
                        h("span", null, item.label),
                        extra,
                      );
                    }),
                  ),
                  h(
                    "div",
                    { className: "ol-tabpane", role: "tabpanel", id: "ol-pane-chat", "aria-labelledby": "ol-tab-chat", hidden: tab !== "chat" },
                    h(ChatPanel, {
                      key: chatInstance,
                      config,
                      models: chatModels,
                      selectedModel,
                      onSelectModel: setSelectedModel,
                      running,
                      starting: !!status.starting,
                      busy,
                      notify,
                      onActivity: setChatActivity,
                      onStartEngine: () => runAction("engine-start", () => api("engine/start", { method: "POST" }), "Ollama 服务已启动"),
                      onGoModels: () => setTab("models"),
                    }),
                  ),
                  h(
                    "div",
                    { className: "ol-tabpane", role: "tabpanel", id: "ol-pane-models", "aria-labelledby": "ol-tab-models", hidden: tab !== "models" },
                    h(ModelsPanel, {
                      models,
                      loading: modelsLoading,
                      warning: modelsWarning,
                      running,
                      busy,
                      notify,
                      config,
                      onRefresh: refreshModels,
                      onSelectChat: (id) => {
                        setSelectedModel(id);
                        setTab("chat");
                      },
                      onPullFinished: (name) => {
                        return refreshModels().then((res) => {
                          const list = (res && res.models) || [];
                          const found = list.find((m) => m.id === name);
                          if (found && found.chatCapable) setSelectedModel(name);
                        });
                      },
                      onAction: runAction,
                    }),
                  ),
                  h(
                    "div",
                    { className: "ol-tabpane", role: "tabpanel", id: "ol-pane-engine", "aria-labelledby": "ol-tab-engine", hidden: tab !== "engine" },
                    h(EnginePanel, {
                      status,
                      busy,
                      runAction,
                      install,
                      onInstallStart,
                      onInstallCancel,
                      onSaveEngineConfig,
                      refreshStatus,
                    }),
                  ),
                  h(
                    "div",
                    { className: "ol-tabpane", role: "tabpanel", id: "ol-pane-settings", "aria-labelledby": "ol-tab-settings", hidden: tab !== "settings" },
                    h(SettingsPanel, {
                      status,
                      models,
                      busy,
                      onSaveChatConfig,
                      onSaveUpdateConfig,
                      notify,
                    }),
                  ),
                  h(
                    "footer",
                    { className: "ol-footer" },
                    h("span", null, "dsh-ollama-local", headerVersion ? ` v${headerVersion}` : "", " · 本地推理，流式输出"),
                    h("span", null, config.updateRepo ? `更新源：${config.updateRepo}` : "更新源未配置"),
                  ),
                ),
          h(
            "div",
            { className: "ol-toasts", "aria-live": "polite", "aria-atomic": "false" },
            toasts.map((t) =>
              h(
                "div",
                { key: t.id, className: cx("ol-toast", t.tone), role: t.tone === "error" ? "alert" : "status" },
                h(Icon, { name: t.tone === "success" || t.tone === "info" ? "check" : "alert", size: 15 }),
                h("span", null, t.text),
                h(
                  "button",
                  { type: "button", className: "ol-toast-close", "aria-label": "关闭提示", onClick: () => dismissToast(t.id) },
                  h(Icon, { name: "x", size: 13 }),
                ),
              ),
            ),
          ),
        ),
      );
    }

    function apply(ctx) {
      let slots = null;
      try {
        slots = ctx.get?.("slots");
      } catch {
        slots = null;
      }
      if (slots && typeof slots.register === "function") {
        const injectSlots = () => {
          const dispose = slots.inject("settings.section", () =>
            slots.register(
              {
                name: "settings.section",
                id: "dsh-ollama-local",
                order: 94,
                label: () => "Ollama 本地模型",
                inject: () => ({}),
              },
              function DshOllamaLocalSettingsSection() {
                return h(App, {});
              },
            ),
          );
          return dispose;
        };
        if (typeof ctx.effect === "function") ctx.effect(injectSlots, "dsh-ollama-local: settings section");
        else injectSlots();
      }
    }

    const inject = [];
    module.exports = { name: "dsh-ollama-local", inject, apply };
    return module.exports;
  },
});
