// Keep a session-local stack. Browser history can contain login screens,
// another user's routes or stale entries from earlier visits to Home.
export function createNavigation() {
  const stack = ['dashboard']
  return {
    visit(page) {
      if (page === 'dashboard') stack.length = 1
      else if (stack[stack.length - 1] !== page) stack.push(page)
    },
    previous() { return stack[stack.length-2] },
    back() {
      if (stack.length === 1) return null
      stack.pop()
      return stack[stack.length - 1]
    }
  }
}

function dismissLayer(root) {
  const dialogs = root.querySelectorAll('dialog[open]')
  const dialog = dialogs[dialogs.length - 1]
  if (dialog) {
    // Respect the existing cancel handlers, including busy form guards.
    if (dialog.dispatchEvent(new Event('cancel', {cancelable:true}))) dialog.close()
    return true
  }
  const overlays = root.querySelectorAll('.fixed.inset-0')
  const overlay = overlays[overlays.length - 1]
  if (overlay) {
    const modal = overlay.querySelector('[role="dialog"]')
    if (modal && !modal.dispatchEvent(new KeyboardEvent('keydown', {
      key:'Escape', bubbles:true, cancelable:true
    }))) return true
    const close = [...overlay.querySelectorAll('button')].find(button =>
      /^(cancel|close|close profile)$/i.test(button.textContent.trim()))
    if (close) {
      close.click()
      return true
    }
  }
  const panel = root.querySelector('[data-dismiss-inbox]')
  if (panel) {
    panel.click()
    return true
  }
  const documents = root.querySelector('.phoneBody .lor-section-heading button') ||
    root.querySelector('.phoneBody .admin-button.mb-4')
  if (documents && /^(Close|← All documents)$/.test(documents.textContent.trim())) {
    documents.click()
    return true
  }
  return false
}

export function handleBack(event, root, navigation, go) {
  if (dismissLayer(root)) {
    event.preventDefault()
    return
  }
  const previous = navigation.back()
  if (previous === null) return
  event.preventDefault()
  go(previous)
}
