import { defineConfig } from '@playwright/test';
import meeting from './playwright.meeting-phrase.config';

export default defineConfig({
  ...meeting,
  testMatch: 'meeting-orientation.spec.ts',
  metadata: { cameraOrientation: true },
  timeout: 240000,
});
