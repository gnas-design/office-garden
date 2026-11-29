// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 SangLN
// CSS cửa sổ 🏆 Xếp hạng chung (src/xephang.js, mockup mockups/xep-hang/xep-hang.html). Chèn một lần khi chunk nạp.
export default `
.xh-back { position: fixed; inset: 0; z-index: 95; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(6, 9, 20, .62); }
.xh-win { width: min(920px, 100%); height: min(600px, calc(100vh - 32px)); display: flex; flex-direction: column; overflow: hidden; background: #141829; color: #e8ebf5; border: 1px solid #3a4160; border-radius: 18px; box-shadow: 0 20px 60px rgba(0, 0, 0, .65); font: 500 13.5px Inter, system-ui, sans-serif; }
.xh-hd { display: flex; align-items: center; gap: 12px; padding: 13px 18px; border-bottom: 1px solid #2a3048; }
.xh-hd h2 { margin: 0; font-size: 21px; font-weight: 900; white-space: nowrap; } .xh-hd small { color: #9aa3bd; font-size: 13px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.xh-hd button { all: unset; cursor: pointer; margin-left: auto; font-size: 18px; color: #9aa3bd; padding: 2px 8px; border-radius: 8px; } .xh-hd button:hover { background: #232944; color: #fff; }
.xh-bd { display: flex; flex: 1; min-height: 0; }
.xh-nav { width: 214px; flex: none; border-right: 1px solid #2a3048; padding: 6px 8px; overflow: auto; scrollbar-width: thin; }
.xh-nav button { all: unset; box-sizing: border-box; display: block; width: 100%; cursor: pointer; padding: 3px 10px; border-radius: 7px; margin: 0; border-left: 3px solid transparent; line-height: 1.35; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.xh-nav button:hover { background: #1d2238; } .xh-nav button.on { background: rgba(244, 160, 24, .14); color: #ffd36a; font-weight: 800; border-left-color: #f4a018; }
.xh-nav button:focus-visible { outline: 2px solid #f4a018; outline-offset: -2px; } .xh-nav button.soon { opacity: .4; cursor: default; } .xh-nav button.soon:hover { background: none; }
.xh-nav hr { border: 0; border-top: 1px solid #2a3048; margin: 4px; } .xh-nav button.fold { color: #c3c9dd; font-weight: 800; margin-top: 2px; } .xh-nav button.kid { padding-left: 24px; } .xh-nav button[hidden] { display: none; }
.xh-gh { margin: 2px 2px 4px; font-size: 12px; font-weight: 800; color: #8a93ad; letter-spacing: .04em; } .xh-tt + .xh-gh { margin-top: 10px; }
.xh-ct { flex: 1; min-width: 0; padding: 10px 18px; overflow: auto; }
.xh-ft { border-top: 1px solid #2a3048; padding: 9px 18px; font-size: 13.5px; background: #181d31; min-height: 20px; } .xh-ft b { color: #ffd36a; }
.xh-cd { display: flex; align-items: center; gap: 10px; background: #2a1d08; border: 1px solid #6b4a12; border-radius: 10px; padding: 7px 14px; font-size: 13.5px; color: #ffd36a; margin-bottom: 8px; } .xh-cd span:last-child { margin-left: auto; color: #c9a35a; white-space: nowrap; }
.xh-tt { display: flex; flex-direction: column; border: 1px solid #2f3655; border-radius: 12px; overflow: hidden; }
.xh-tr { all: unset; box-sizing: border-box; display: grid; grid-template-columns: 30% 34% 1fr; gap: 10px; align-items: center; height: 34px; padding: 0 12px; border-top: 1px solid #262c45; cursor: pointer; font-size: 13.5px; }
.xh-tr:first-child { border-top: 0; } .xh-tr:not(.hd):not([disabled]):hover { background: #1d2238; } .xh-tr[disabled] { cursor: default; }
.xh-tr.hd { cursor: default; background: #181d31; font-size: 11px; font-weight: 800; color: #8a93ad; text-transform: uppercase; letter-spacing: .05em; height: 26px; }
.xh-tr .c { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .xh-tr .t { color: #ffd36a; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.xh-tr .w { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .xh-tr .w b { font-weight: 800; } .xh-tr .w small { margin-left: 6px; font-size: 11px; color: #8a93ad; } /* một dòng: tên đậm + số xám ngay cạnh */ .xh-tr .w .none { color: #6b7391; }
.xh-tr.me { background: rgba(244, 160, 24, .16); } .xh-tr.me:hover { background: rgba(244, 160, 24, .22) !important; }
.xh-tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; } .xh-tabs .sp { flex: 1; }
.xh-tabs button { all: unset; cursor: pointer; padding: 6px 13px; border-radius: 999px; background: #232944; font-size: 13px; font-weight: 700; } .xh-tabs button:hover { background: #2e3557; }
.xh-tabs button.on { background: #f4a018; color: #1d1200; } .xh-tabs button.k { background: #1d2238; } .xh-tabs button.k.on { background: #3a4160; color: #fff; }
.xh-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; } .xh-cols.one { grid-template-columns: 1fr; }
.xh-col h4 { margin: 0 0 2px; font-size: 13px; color: #c3c9dd; font-weight: 800; } .xh-col h4 + small { display: block; margin-bottom: 6px; font-size: 11.5px; color: #8a93ad; }
.xh-r { display: flex; align-items: center; gap: 10px; padding: 5px 10px; border-radius: 8px; font-size: 14px; border: 1px solid transparent; } .xh-r:nth-child(odd of .xh-r) { background: #1a1f35; }
.xh-r .h { width: 26px; flex: none; text-align: center; font-weight: 800; } .xh-r .n { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .xh-r .n small { margin-left: 6px; font-size: 11px; color: #8a93ad; }
.xh-r .s { color: #ffd36a; font-weight: 800; font-variant-numeric: tabular-nums; } .xh-r .b { min-width: 58px; text-align: right; font-size: 12px; color: #c9a35a; }
.xh-r.me { background: rgba(244, 160, 24, .2) !important; border-color: #f4a018; } .xh-r.low { opacity: .55; } .xh-r.gap { justify-content: center; color: #6b7391; background: none !important; padding: 0; }
.xh-ttl { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin: 2px 0 8px; font-size: 12.5px; color: #c3c9dd; font-weight: 700; }
.xh-note { padding: 18px 6px; color: #8a93ad; font-size: 13px; text-align: center; line-height: 1.55; }
.xh-fn { display: flex; flex-wrap: wrap; gap: 6px 14px; margin-top: 12px; font-size: 11.5px; color: #8a93ad; } .xh-fn .w { color: #fbbf24; } .xh-fn .pill { background: #232944; padding: 2px 8px; border-radius: 999px; color: #ffd36a; }
.xh-who { display: flex; flex-direction: column; gap: 8px; margin-bottom: 12px; padding: 12px 14px; background: #1d2238; border: 1px solid #2f3655; border-radius: 12px; } .xh-who .x { color: #8a93ad; font-size: 12.5px; }
@media (max-width: 760px) { .xh-nav { width: 150px; } .xh-cols { grid-template-columns: 1fr; } }
`;
