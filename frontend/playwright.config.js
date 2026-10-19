import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./tests',testIgnore:'research-consent.spec.js',workers:1,timeout:60000,use:{baseURL:'http://127.0.0.1:5173',browserName:'chromium',channel:'msedge',headless:true,viewport:{width:1440,height:960}},reporter:'list'});
