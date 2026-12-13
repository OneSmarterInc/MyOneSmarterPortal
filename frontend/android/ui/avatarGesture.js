export function avatarGesture(clock = globalThis) {
  let pending, hold, held = false
  function up() {
    clock.clearTimeout(hold)
  }
  function cancel() {
    up()
    clock.clearTimeout(pending)
    pending = undefined
  }
  return {
    up, cancel,
    down(choose) {
      held = false
      up()
      hold = clock.setTimeout(()=>{
        cancel()
        held = true
        choose()
      }, 500)
    },
    tap(menu, quickSwitch) {
      up()
      if (held) { held = false; return }
      if (pending !== undefined) {
        cancel()
        quickSwitch()
      } else {
        pending = clock.setTimeout(()=>{pending = undefined; menu()}, 280)
      }
    }
  }
}
