import InputManager from './InputManager'
import { directionCodes, type PlayerControl } from './bindings'

// 键位允许冲突。引擎只把方向键数组传给 lastPressed，用独立的逻辑键区分两部手机。
export default class LocalInput extends InputManager {
  readonly controls: PlayerControl[]
  private readonly phones: InputManager[]

  constructor(private readonly keyboard: PlayerControl[]) {
    super(keyboard)
    this.controls = keyboard.map((_, i) => ({
      up: i + 'U',
      down: i + 'D',
      left: i + 'L',
      right: i + 'R',
      fire: i + 'F',
    }))
    this.phones = keyboard.map(() => new InputManager())
  }

  button(i: number, key: keyof PlayerControl, down: boolean) {
    const phone = this.phones[i]
    const code = this.controls[i][key]
    if (down) phone.keyDown(code)
    else phone.keyUp(code)
  }

  // 断线时也丢弃还没被本帧消费的开火边沿，不能影响键盘或队友。
  resetPhone(i: number) {
    this.phones[i] = new InputManager()
  }

  override lastPressed(codes: string[]) {
    const i = this.controls.findIndex((c) => codes.includes(c.up))
    if (i < 0) return super.lastPressed(codes)
    const phone = this.phones[i].lastPressed(codes)
    if (phone != null) return phone
    const keys = directionCodes(this.keyboard[i])
    const key = super.lastPressed(keys)
    return key == null ? null : directionCodes(this.controls[i])[keys.indexOf(key)]
  }

  override consumeFire(c: PlayerControl) {
    const i = this.controls.indexOf(c)
    return super.consumeFire(this.keyboard[i]) || this.phones[i].consumeFire(c)
  }

  override firePressed(c: PlayerControl) {
    const i = this.controls.indexOf(c)
    return super.firePressed(this.keyboard[i]) || this.phones[i].firePressed(c)
  }

  override touched(c: PlayerControl) {
    const i = this.controls.indexOf(c)
    return super.touched(this.keyboard[i]) || this.phones[i].touched(c)
  }

  override held(c: PlayerControl) {
    const i = this.controls.indexOf(c)
    return super.held(this.keyboard[i]) || this.phones[i].held(c)
  }

  override endTick() {
    super.endTick()
    for (const phone of this.phones) phone.endTick()
  }

  override releaseAll() {
    super.releaseAll()
    for (const phone of this.phones) phone.releaseAll()
  }
}
