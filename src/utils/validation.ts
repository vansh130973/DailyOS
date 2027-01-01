import { z } from 'zod';

/** Calendar-valid YYYY-MM-DD string (not just a regex-shaped date). */
export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.')
  .refine((value) => {
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  }, 'Enter a real calendar date.');

/** 24-hour HH:MM string with valid hour and minute ranges. */
export const localTimeSchema = z
  .string()
  .regex(/^\d{2}:\d{2}$/, 'Use 24-hour HH:MM time format.')
  .refine((value) => {
    const [hours, minutes] = value.split(':').map(Number);
    return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59;
  }, 'Enter a valid time.');

/** IANA timezone validation using the runtime's Intl timezone database. */
export const timeZoneSchema = z
  .string()
  .min(1)
  .max(60)
  .refine((value) => {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, 'Enter a valid IANA timezone, such as Asia/Kolkata.');

/** Decimal amount constrained to NUMERIC(12,2) storage. */
export const decimalAmountSchema = z
  .string()
  .regex(/^\d+(?:\.\d{1,2})?$/, 'Enter a non-negative decimal amount with up to 2 decimal places.')
  .refine((value) => value.split('.')[0].length <= 10, 'Amount exceeds the supported 10-digit whole-number range.');

export const currencyCodeSchema = z
  .string()
  .regex(/^[A-Z]{3}$/i, 'Currency must be a 3-letter ISO-style code.')
  .transform((value) => value.toUpperCase());
