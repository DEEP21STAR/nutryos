import { describe, expect, it } from 'vitest'
import { numberWordsToDigits, parseSetPhrase } from '@/lib/setPhrase'

const known = ['Bench press', 'Back squat', 'Squat', 'Barbell row', 'Overhead press']

describe('numberWordsToDigits', () => {
  it('handles tens, hundreds and halves', () => {
    expect(numberWordsToDigits('sixty')).toBe('60')
    expect(numberWordsToDigits('twenty five')).toBe('25')
    expect(numberWordsToDigits('one hundred and twenty')).toBe('120')
    expect(numberWordsToDigits('sixty two and a half kilos')).toBe('62.5 kilos')
    expect(numberWordsToDigits('eighty point five')).toBe('80.5')
    expect(numberWordsToDigits('bench press eight reps')).toBe('bench press 8 reps')
  })
})

describe('parseSetPhrase', () => {
  it('weight in kilos then reps', () => {
    expect(parseSetPhrase('bench press sixty kilos eight reps', known)).toEqual({ exercise: 'Bench press', weightKg: 60, reps: 8, sets: 1 })
  })
  it('reps then weight', () => {
    expect(parseSetPhrase('eight reps at sixty', known)).toEqual({ exercise: undefined, weightKg: 60, reps: 8, sets: 1 })
  })
  it('"X for Y" and "X by Y" mean weight then reps', () => {
    expect(parseSetPhrase('back squat 100 for 5', known)).toMatchObject({ exercise: 'Back squat', weightKg: 100, reps: 5 })
    expect(parseSetPhrase('sixty by eight', known)).toMatchObject({ weightKg: 60, reps: 8 })
  })
  it('sets of reps at a weight adds several sets', () => {
    expect(parseSetPhrase('three sets of ten at fifty', known)).toMatchObject({ sets: 3, reps: 10, weightKg: 50 })
  })
  it('keeps decimals and caps absurd set counts', () => {
    expect(parseSetPhrase('overhead press forty two and a half kilos six reps', known)).toMatchObject({ exercise: 'Overhead press', weightKg: 42.5, reps: 6 })
    expect(parseSetPhrase('fifty sets of ten at fifty', known)?.sets).toBe(10)
  })
  it('prefers the longest exercise name', () => {
    expect(parseSetPhrase('back squat 100 for 5', known)?.exercise).toBe('Back squat')
  })
  it('returns null when there is no number to log', () => {
    expect(parseSetPhrase('bench press', known)).toBeNull()
    expect(parseSetPhrase('', known)).toBeNull()
  })
})
