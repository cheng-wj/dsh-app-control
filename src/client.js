/**
 * dsh-app-control — browser half (hand-written ModuleLoader bundle).
 *
 * The host half already knows how to restart DSH safely. This half adds the
 * thing a mouse user expects: a small restart button in the desktop sidebar,
 * immediately left of the avatar, with a confirmation popover before anything
 * is interrupted.
 *
 * Why the button is portalled instead of registered in a slot of its own:
 * the official `sidebar.settings` row renders the account launcher as a single
 * slot, with no extension point between it and the other footer indicators.
 * `sidebar.footer.action` lives in the block ABOVE that row. To sit beside the
 * avatar on the same line, this bundle keeps a tiny display:contents host
 * inside the official trigger row and portals the React button into it. The
 * host is NOT a React-managed child, so the official tree can re-render
 * freely; it is removed when the sidebar collapses or this entry unmounts.
 *
 * The request goes to the same-origin route registered by the host half
 * (`/dsh-app-control/api/restart`), which calls the existing detached WMI
 * scheduler. No second shutdown implementation lives in the browser.
 *
 * Hand-written bundle rules (no build step in this repo):
 *   - ONE window.__ModuleLoader__.load({...}) call, id = package name;
 *   - require only shared baseline modules (react, react-dom here);
 *   - plain React.createElement, no JSX/TS, components at module level;
 *   - package.json `dsh.client` declares the client face and its slot service.
 */
window.__ModuleLoader__.load({
    id: 'dsh-app-control',
    factory: (require) => {
        const module = { exports: {} }
        const exports = module.exports
        Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

        const React = require('react')
        const ReactDOM = require('react-dom')
        const { useEffect, useRef, useState } = React
        const h = React.createElement

        const TAG = '[dsh-app-control/client]'
        const ENDPOINT = '/dsh-app-control/api/restart'
        /** Seconds between the confirmed click and DSH being closed by the scheduler. */
        const RESTART_DELAY_SECONDS = 1
        const STYLE_ID = 'dsh-app-control-client-style'
        const POPOVER_WIDTH = 268
        const TITLE_ID = 'dsh-app-control-confirm-title'
        const DESC_ID = 'dsh-app-control-confirm-desc'

        const CSS = `
.dsh-app-control-restart {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    box-sizing: border-box;
    width: 30px;
    height: 30px;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: var(--dsw-radius-md, 8px);
    background: transparent;
    color: var(--dsw-alias-label-secondary, currentColor);
    font: inherit;
    cursor: pointer;
    -webkit-app-region: no-drag;
    transition: background-color 120ms ease, color 120ms ease, opacity 120ms ease;
}
@media (hover: hover) {
    .dsh-app-control-restart:hover:not(:disabled) {
        background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.14));
        color: var(--dsw-alias-label-primary, currentColor);
    }
}
.dsh-app-control-restart:active:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-active, rgba(127, 127, 127, 0.2));
}
.dsh-app-control-restart:focus-visible {
    outline: 2px solid var(--dsw-focus-ring-color, #4d6bfe);
    outline-offset: -1px;
}
.dsh-app-control-restart:disabled {
    cursor: default;
    opacity: 0.55;
}
.dsh-app-control-restart--rail {
    width: 36px;
    height: 36px;
    margin: 2px 0;
    border-radius: 50%;
}
.dsh-app-control-restart[data-busy='true'] svg {
    animation: dsh-app-control-spin 900ms linear infinite;
}
.dsh-app-control-popover {
    position: fixed;
    z-index: 1200;
    box-sizing: border-box;
    padding: 14px 14px 12px;
    border: 0;
    border-radius: var(--dsw-radius-lg, 14px);
    background: var(--dsw-alias-bg-layer-2, #ffffff);
    color: var(--dsw-alias-label-primary, #222222);
    box-shadow: var(--dsw-elevation-prominent, 0 8px 28px rgba(0, 0, 0, 0.18));
    font: inherit;
    font-size: 13px;
    line-height: 20px;
    text-align: left;
    user-select: none;
    -webkit-app-region: no-drag;
    animation: dsh-app-control-pop-in 120ms ease-out;
}
.dsh-app-control-title {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    line-height: 20px;
    color: var(--dsw-alias-label-primary, inherit);
}
.dsh-app-control-desc {
    margin: 6px 0 0;
    font-size: 13px;
    line-height: 20px;
    color: var(--dsw-alias-label-secondary, inherit);
}
.dsh-app-control-error {
    margin: 8px 0 0;
    font-size: 12px;
    line-height: 18px;
    color: var(--dsw-alias-state-error-primary, #e5484d);
    overflow-wrap: anywhere;
}
.dsh-app-control-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 12px;
}
.dsh-app-control-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    height: 30px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--dsw-radius-md, 8px);
    background: transparent;
    color: var(--dsw-alias-label-primary, inherit);
    font: inherit;
    font-size: 13px;
    line-height: 30px;
    cursor: pointer;
    white-space: nowrap;
    -webkit-app-region: no-drag;
}
@media (hover: hover) {
    .dsh-app-control-btn:hover:not(:disabled) {
        background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.14));
    }
}
.dsh-app-control-btn--primary {
    background: var(--dsw-alias-button-primary-fill, #4d6bfe);
    color: var(--dsw-alias-label-primary-foreground, #ffffff);
}
@media (hover: hover) {
    .dsh-app-control-btn--primary:hover:not(:disabled) {
        background: var(--dsw-alias-button-primary-hover, #3f5be8);
    }
}
.dsh-app-control-btn:focus-visible {
    outline: 2px solid var(--dsw-focus-ring-color, #4d6bfe);
    outline-offset: 1px;
}
.dsh-app-control-btn:disabled {
    cursor: default;
    opacity: 0.55;
}
@keyframes dsh-app-control-spin {
    to { transform: rotate(360deg); }
}
@keyframes dsh-app-control-pop-in {
    from { opacity: 0; transform: translateY(4px); }
    to { opacity: 1; transform: translateY(0); }
}
@media (prefers-reduced-motion: reduce) {
    .dsh-app-control-restart,
    .dsh-app-control-popover {
        animation: none;
        transition: none;
    }
    .dsh-app-control-restart[data-busy='true'] svg {
        animation: none;
    }
}
`

        /**
         * Insert the stylesheet once per page. Updating textContent on every
         * ensure keeps HMR code replacement coherent without leaking a second
         * style tag. A tiny leftover <style> after an uninstall is inert.
         */
        function ensureStyle() {
            if (typeof document === 'undefined' || !document.head) return
            let style = document.getElementById(STYLE_ID)
            if (style === null) {
                style = document.createElement('style')
                style.id = STYLE_ID
                document.head.appendChild(style)
            }
            if (style.textContent !== CSS) style.textContent = CSS
        }

        /** Only the Windows desktop preload sets data-platform=win32. */
        function isWindowsDesktop() {
            return document.documentElement?.dataset?.platform === 'win32'
        }

        /**
         * The account launcher's trigger row: the flex line that contains the
         * avatar/name button and the official connection/update indicators.
         * The slot anchor is layout-neutral (display:contents); its parent is
         * the row element owned by the official settings shell.
         */
        function findAvatarRow() {
            const settings = document.querySelector('[data-slot="sidebar.settings"]')
            if (settings === null) return null
            const launcher = settings.querySelector('[data-slot="settings.launcher"]')
            return launcher?.parentElement ?? null
        }

        function RestartIcon() {
            return h(
                'svg',
                {
                    width: 16,
                    height: 16,
                    viewBox: '0 0 24 24',
                    fill: 'none',
                    stroke: 'currentColor',
                    strokeWidth: 1.8,
                    strokeLinecap: 'round',
                    strokeLinejoin: 'round',
                    'aria-hidden': 'true',
                    focusable: 'false',
                },
                h('path', { d: 'M20 11a8 8 0 1 0-2.34 5.66' }),
                h('path', { d: 'M20 4v7h-7' }),
            )
        }

        /** Fixed popover geometry: centred on the button when there is room, kept inside the viewport. */
        function popoverGeometry(button) {
            const viewportWidth = Math.max(320, window.innerWidth || document.documentElement.clientWidth || 0)
            const viewportHeight = Math.max(240, window.innerHeight || document.documentElement.clientHeight || 0)
            const width = Math.min(POPOVER_WIDTH, viewportWidth - 16)
            const rect = button?.getBoundingClientRect()
            if (rect === undefined) return { left: 8, bottom: 64, width }
            const centred = rect.left + rect.width / 2 - width / 2
            const left = Math.min(Math.max(8, centred), Math.max(8, viewportWidth - width - 8))
            const bottom = Math.max(8, viewportHeight - rect.top + 10)
            return { left, bottom, width }
        }

        function messageOf(error) {
            if (error && typeof error.message === 'string' && error.message !== '') return error.message
            return String(error)
        }

        /**
         * The restart control. An expanded sidebar shows the portalled icon
         * directly left of the avatar. If a layout keeps the footer visible
         * while collapsed, the same component renders in the official footer
         * action slot as an icon-only button; this Windows build hides the
         * whole official footArea with the collapsed rail, so the control then
         * hides together with the avatar.
         */
        function RestartControl(props) {
            const wide = props.wide !== false
            const [host, setHost] = useState(null)
            const [open, setOpen] = useState(false)
            const [phase, setPhase] = useState('idle')
            const [error, setError] = useState('')
            const [, refreshPosition] = useState(0)
            const buttonRef = useRef(null)
            const cancelRef = useRef(null)

            useEffect(() => {
                ensureStyle()
            }, [])

            // Attach a dedicated portal host immediately before the avatar
            // launcher. Retry briefly in case the footer renders a frame later.
            useEffect(() => {
                if (!wide) {
                    setHost(null)
                    return undefined
                }
                let cancelled = false
                let timer
                let tries = 0
                let node = null
                const attach = () => {
                    if (cancelled || !isWindowsDesktop()) return
                    const row = findAvatarRow()
                    if (row === null) {
                        if (tries++ < 40) timer = setTimeout(attach, 50)
                        return
                    }
                    node = document.createElement('span')
                    node.setAttribute('data-dsh-app-control-host', '')
                    node.style.display = 'contents'
                    row.insertBefore(node, row.firstChild)
                    setHost(node)
                }
                attach()
                return () => {
                    cancelled = true
                    clearTimeout(timer)
                    if (node?.parentNode) node.parentNode.removeChild(node)
                }
            }, [wide])

            // Keep the popover above the button through resizes and any scroll.
            useEffect(() => {
                if (!open) return undefined
                const update = () => { refreshPosition(tick => tick + 1) }
                window.addEventListener('resize', update)
                window.addEventListener('scroll', update, true)
                return () => {
                    window.removeEventListener('resize', update)
                    window.removeEventListener('scroll', update, true)
                }
            }, [open])

            // Put initial focus on the safe choice while the confirmation is open.
            useEffect(() => {
                if (!open) return undefined
                const timer = setTimeout(() => {
                    cancelRef.current?.focus()
                }, 0)
                return () => clearTimeout(timer)
            }, [open])

            // Escape / outside click dismiss the confirmation; never while a
            // restart request has already been dispatched.
            useEffect(() => {
                if (!open) return undefined
                const dismiss = () => {
                    if (phase === 'restarting') return
                    setOpen(false)
                    setPhase('idle')
                    setError('')
                    buttonRef.current?.focus()
                }
                const onPointerDown = (event) => {
                    const target = event.target
                    if (target instanceof Element
                        && target.closest('.dsh-app-control-popover, .dsh-app-control-restart') !== null) return
                    dismiss()
                }
                const onKeyDown = (event) => {
                    if (event.key !== 'Escape') return
                    event.preventDefault()
                    event.stopPropagation()
                    dismiss()
                }
                document.addEventListener('pointerdown', onPointerDown, true)
                document.addEventListener('keydown', onKeyDown, true)
                return () => {
                    document.removeEventListener('pointerdown', onPointerDown, true)
                    document.removeEventListener('keydown', onKeyDown, true)
                }
            }, [open, phase])

            const closeDialog = () => {
                if (phase === 'restarting') return
                setOpen(false)
                setPhase('idle')
                setError('')
                buttonRef.current?.focus()
            }

            const toggleDialog = () => {
                if (phase === 'restarting') return
                if (open) {
                    closeDialog()
                    return
                }
                setPhase('idle')
                setError('')
                setOpen(true)
            }

            const confirmRestart = () => {
                if (phase === 'restarting') return
                setPhase('restarting')
                setError('')
                fetch(ENDPOINT, {
                    method: 'POST',
                    headers: { 'content-type': 'application/json', accept: 'application/json' },
                    body: '{}',
                })
                    .then(response => response.text().then((text) => {
                        let payload = null
                        try { payload = text ? JSON.parse(text) : null } catch { /* non-JSON error text */ }
                        if (!response.ok || payload === null || payload.ok !== true) {
                            const reason = payload && (payload.error || payload.message)
                                ? String(payload.error || payload.message)
                                : `HTTP ${response.status}`
                            throw new Error(reason)
                        }
                        return payload
                    }))
                    .then(() => {
                        // Success means the detached scheduler owns the restart
                        // now. Stay in the busy state until the window goes away.
                    })
                    .catch((reason) => {
                        setPhase('error')
                        setError(messageOf(reason))
                    })
            }

            const busy = phase === 'restarting'

            const button = h(
                'button',
                {
                    ref: buttonRef,
                    type: 'button',
                    className: 'dsh-app-control-restart' + (wide ? '' : ' dsh-app-control-restart--rail'),
                    'data-dsh-app-control': 'restart',
                    'data-busy': busy ? 'true' : 'false',
                    'aria-label': '重启 Harness',
                    'aria-haspopup': 'dialog',
                    'aria-expanded': open,
                    title: '重启 Harness',
                    disabled: busy,
                    onClick: toggleDialog,
                },
                h(RestartIcon),
            )

            let popover = null
            if (open) {
                const geometry = popoverGeometry(buttonRef.current)
                popover = ReactDOM.createPortal(
                    h(
                        'div',
                        {
                            className: 'dsh-app-control-popover',
                            role: 'dialog',
                            'aria-modal': 'false',
                            'aria-labelledby': TITLE_ID,
                            'aria-describedby': DESC_ID,
                            'data-dsh-app-control': 'confirm',
                            style: {
                                left: `${geometry.left}px`,
                                bottom: `${geometry.bottom}px`,
                                width: `${geometry.width}px`,
                            },
                        },
                        h('div', { className: 'dsh-app-control-title', id: TITLE_ID }, '重启 DeepSeek Harness？'),
                        h(
                            'div',
                            { className: 'dsh-app-control-desc', id: DESC_ID },
                            `当前会话会中断，应用将在约 ${RESTART_DELAY_SECONDS} 秒后关闭并自动重开。`,
                        ),
                        error === ''
                            ? null
                            : h('div', { className: 'dsh-app-control-error', role: 'alert' }, `重启失败：${error}`),
                        h(
                            'div',
                            { className: 'dsh-app-control-actions' },
                            h(
                                'button',
                                {
                                    ref: cancelRef,
                                    type: 'button',
                                    className: 'dsh-app-control-btn',
                                    disabled: busy,
                                    onClick: closeDialog,
                                },
                                '取消',
                            ),
                            h(
                                'button',
                                {
                                    type: 'button',
                                    className: 'dsh-app-control-btn dsh-app-control-btn--primary',
                                    disabled: busy,
                                    onClick: confirmRestart,
                                },
                                busy ? '正在重启…' : phase === 'error' ? '重试' : '重启',
                            ),
                        ),
                    ),
                    document.body,
                )
            }

            let entry = null
            if (wide) {
                if (host !== null && host.isConnected) entry = ReactDOM.createPortal(button, host)
            } else if (isWindowsDesktop()) {
                entry = button
            }

            return h(React.Fragment, null, entry, popover)
        }

        exports.name = 'dsh-app-control/client'
        exports.inject = ['slots']
        exports.apply = function apply(ctx) {
            try {
                ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
                    name: 'sidebar.footer.action',
                    id: 'dsh-app-control-restart',
                    order: 100,
                    label: '重启 Harness',
                }, RestartControl))
            } catch (error) {
                console.warn(`${TAG} restart button registration failed: ${messageOf(error)}`)
            }
        }

        return module.exports
    },
})
