import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir:'./tests/ui',
  fullyParallel:true,
  retries:0,
  workers:3,
  timeout:35000,
  expect:{timeout:4200},
  reporter:[['list'],['json',{outputFile:'test-results/summary.json'}]],
  use:{
    viewport:{width:1440,height:900},
    locale:'zh-CN',
    timezoneId:'Asia/Shanghai',
    colorScheme:'light',
    offline:true,
    screenshot:'only-on-failure',
    trace:'retain-on-failure',
    actionTimeout:4500,
    launchOptions:{args:['--disable-default-apps']},
  },
})
