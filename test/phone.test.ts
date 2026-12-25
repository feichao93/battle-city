import { describe, expect, it } from 'vitest'
import { directionCodes, PLAYER1_CONTROL, PLAYER2_CONTROL } from '../src/input/bindings'
import LocalInput from '../src/input/LocalInput'
import { PhoneSeat, type PhoneRoom } from '../src/input/phone'

function fixture() {
  const events = new EventTarget()
  const emit = (type: string, detail: object) =>
    events.dispatchEvent(new CustomEvent(type, { detail }))
  const on = <T>(type: string, callback: (value: T) => void) => {
    const send = (e: Event) => callback((e as CustomEvent<T>).detail)
    events.addEventListener(type, send)
    return () => events.removeEventListener(type, send)
  }
  let closed = 0
  const room: PhoneRoom = {
    players: new Map([['A', { connected: true }]]),
    joinCode: null,
    joinURL: '',
    on,
    session: { reconnect: true, on },
    view() {},
    close() {
      closed++
    },
  }
  const seat = new PhoneSeat(0, 'P1 YELLOW', '#ffcf42', async () => room)
  const send = (playerId: string, ...keys: number[]) =>
    emit('input', {
      playerId,
      input: { buttons: Array.from({ length: 16 }, (_, i) => Number(keys.includes(i))) },
    })
  return { seat, send, emit, room, closed: () => closed }
}

describe('本地手机手柄', () => {
  it('改键冲突也不串台；松开方向恢复键盘，断开不清除键盘和队友', () => {
    const keys = { ...PLAYER1_CONTROL, up: 'KeyQ' }
    const input = new LocalInput([keys, keys])
    const [a, b] = input.controls
    input.keyDown('KeyQ')
    input.button(0, 'left', true)
    input.button(0, 'fire', true)
    expect(input.lastPressed(directionCodes(a))).toBe(a.left)
    expect(input.lastPressed(directionCodes(b))).toBe(b.up)
    expect(input.consumeFire(b)).toBe(false)
    input.button(1, 'fire', true)
    input.resetPhone(0)
    expect(input.consumeFire(a)).toBe(false)
    expect(input.lastPressed(directionCodes(a))).toBe(a.up)
    expect(input.consumeFire(b)).toBe(true)
  })

  it('按住持续开火，短按保留一个 tick，断线丢弃未消费的边沿', async () => {
    const input = new LocalInput([PLAYER1_CONTROL, PLAYER2_CONTROL])
    const [a] = input.controls
    const { seat, send, emit, room } = fixture()
    seat.context('play', input)
    await seat.connect()
    send('B', 0, 12)
    expect(input.held(a)).toBe(false)
    send('A', 0, 12)
    expect(input.touched(a)).toBe(true)
    input.endTick()
    expect(input.consumeFire(a)).toBe(true)
    expect(input.firePressed(a)).toBe(false)
    send('A')
    send('A', 0)
    send('A')
    expect(input.consumeFire(a)).toBe(true)
    input.endTick()
    expect(input.consumeFire(a)).toBe(false)
    send('A', 0, 14)
    room.players.get('A')!.connected = false
    emit('leave', { playerId: 'A' })
    expect(input.held(a)).toBe(false)
    expect(input.consumeFire(a)).toBe(false)
    expect(seat.status.getState().state).toBe('dropped')
    room.players.get('A')!.connected = true
    emit('join', { playerId: 'A' })
    send('A', 0)
    expect(input.consumeFire(a)).toBe(true)
    emit('disconnected', {})
    expect(input.consumeFire(a)).toBe(false)
    room.players.clear()
    emit('removed', { playerId: 'A' })
    expect(seat.status.getState().state).toBe('expired')
  })

  it('按住确认不带入战场；暂停和恢复都要新按下', async () => {
    const { seat, send, emit, closed } = fixture()
    const input = new LocalInput([PLAYER1_CONTROL])
    let pauses = 0
    await seat.connect()
    seat.context('loading')
    send('A', 0)
    seat.context('play', input, () => pauses++)
    send('A', 0, 12)
    expect(input.consumeFire(input.controls[0])).toBe(false)
    send('A', 1)
    send('A', 1, 12)
    expect(pauses).toBe(1)
    emit('event', { playerId: 'A', event: 'controller-leave' })
    send('A', 0)
    expect(closed()).toBe(1)
    expect(input.held(input.controls[0])).toBe(false)
  })

  it('取消建房后迟到的连接必须关闭', async () => {
    const { seat, closed } = fixture()
    const pending = seat.connect()
    seat.close()
    await pending
    expect(closed()).toBe(1)
    expect(seat.status.getState().state).toBe('idle')
  })
})
