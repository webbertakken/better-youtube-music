const SECONDS_PER_MINUTE = 60
const SECONDS_PER_HOUR = 3_600

const twoDigits = (value: number): string => String(value).padStart(2, '0')

/** `m:ss`, or `h:mm:ss` from an hour up, as YouTube Music writes durations. */
export const formatTime = (totalSeconds: number): string => {
  const whole = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0))
  const hours = Math.floor(whole / SECONDS_PER_HOUR)
  const minutes = Math.floor((whole % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE)
  const seconds = whole % SECONDS_PER_MINUTE
  return hours > 0
    ? `${hours}:${twoDigits(minutes)}:${twoDigits(seconds)}`
    : `${minutes}:${twoDigits(seconds)}`
}
