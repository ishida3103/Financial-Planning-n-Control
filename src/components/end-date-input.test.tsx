import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { nextDay } from '@/domain/dates'
import { EndDateInput } from './end-date-input'

describe('nextDay', () => {
  it('soma um dia, virando mês e ano', () => {
    expect(nextDay('2027-11-08')).toBe('2027-11-09')
    expect(nextDay('2027-11-30')).toBe('2027-12-01')
    expect(nextDay('2027-12-31')).toBe('2028-01-01')
    expect(nextDay('2028-02-28')).toBe('2028-02-29')
  })
  it('vazio ou inválido não preenche', () => {
    expect(nextDay('')).toBe('')
    expect(nextDay('08/11/2027')).toBe('')
  })
})

function Pair({ start, initialEnd = '' }: { start: string; initialEnd?: string }) {
  const [end, setEnd] = useState(initialEnd)
  return <EndDateInput aria-label="Fim" start={start} value={end} onValueChange={setEnd} />
}

describe('EndDateInput', () => {
  afterEach(cleanup)
  it('ao clicar vazio, abre no dia seguinte ao início', () => {
    render(<Pair start="2027-11-08" />)
    const input = screen.getByLabelText('Fim') as HTMLInputElement
    expect(input.value).toBe('')
    expect(input.min).toBe('2027-11-08')
    fireEvent.pointerDown(input)
    expect(input.value).toBe('2027-11-09')
  })
  it('não troca uma data fim já escolhida', () => {
    render(<Pair start="2027-11-08" initialEnd="2027-11-20" />)
    const input = screen.getByLabelText('Fim') as HTMLInputElement
    fireEvent.pointerDown(input)
    expect(input.value).toBe('2027-11-20')
  })
  it('sem data início, não preenche', () => {
    render(<Pair start="" />)
    const input = screen.getByLabelText('Fim') as HTMLInputElement
    fireEvent.pointerDown(input)
    expect(input.value).toBe('')
  })
  it('passar com Tab não preenche; abrir pelo teclado preenche', () => {
    render(<Pair start="2027-11-08" />)
    const input = screen.getByLabelText('Fim') as HTMLInputElement
    fireEvent.focus(input)
    fireEvent.keyDown(input, { key: 'Tab' })
    expect(input.value).toBe('')
    fireEvent.keyDown(input, { key: 'ArrowDown', altKey: true })
    expect(input.value).toBe('2027-11-09')
  })
})
