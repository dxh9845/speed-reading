package com.speedreading.briefing.core

import java.time.LocalTime
import java.time.ZonedDateTime

fun nextReminder(now: ZonedDateTime, s: Settings): ZonedDateTime? =
    if (!s.reminder) null
    else (0L..7L).asSequence()
        .map { now.toLocalDate().plusDays(it).atTime(LocalTime.of(s.hour, s.minute)).atZone(now.zone) }
        .firstOrNull { it.isAfter(now) && it.dayOfWeek.value in s.days }
