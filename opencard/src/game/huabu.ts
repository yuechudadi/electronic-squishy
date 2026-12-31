// rect 与 client/page 坐标统一为逻辑像素。Canvas 事件的 x/y 已是局部坐标。
export function measureCanvas(info: any, api: any) {
  let sys: any
  try { sys = api.getSystemInfoSync?.() } catch {}
  const k = sys?.windowWidth > 0 && info.width > sys.windowWidth * 1.2
    ? info.width / sys.windowWidth : 1
  const pixelRatio = Math.min(3, sys?.pixelRatio > 0 ? sys.pixelRatio : 2)
  const rect = {
    left: (info.left || 0) / k, top: (info.top || 0) / k,
    width: info.width / k, height: info.height / k,
  }
  if (info.node) {
    // 必须在 getContext 前预设，部分真机之后修改无效。
    try { info.node.width = Math.round(rect.width * pixelRatio) } catch {}
    try { info.node.height = Math.round(rect.height * pixelRatio) } catch {}
  }
  return { rect, pixelRatio }
}

export function localPoint(e: any, rect: ReturnType<typeof measureCanvas>['rect']) {
  const t = e?.changedTouches?.[0] ?? e?.touches?.[0] ?? e
  if (!rect.width || !t) return
  let x: number, y: number
  if (Number.isFinite(t.clientX) && Number.isFinite(t.clientY)) {
    x = t.clientX - rect.left
    y = t.clientY - rect.top
  } else if (Number.isFinite(t.pageX) && Number.isFinite(t.pageY)) {
    x = t.pageX - rect.left
    y = t.pageY - rect.top
  } else if (Number.isFinite(t.x) && Number.isFinite(t.y)) {
    x = t.x
    y = t.y
  } else if (Number.isFinite(e.detail?.x) && Number.isFinite(e.detail?.y)) {
    x = e.detail.x - rect.left
    y = e.detail.y - rect.top
  } else return
  return { x, y }
}
