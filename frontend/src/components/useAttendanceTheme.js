import {useCallback, useState} from 'react'
import {logoTheme, widgetThemes} from '../../android/ui/widgetThemes'
import './attendanceTheme.css'

export function useAttendanceTheme(today, userId) {
  const [personal, setPersonal] = useState(null)
  const onSchedule = useCallback(feed => {
    setPersonal({userId, dates: widgetThemes(feed)})
  }, [userId])
  const override = personal && personal.userId === userId ? personal.dates[today] : undefined
  return [logoTheme(today, override), onSchedule]
}
