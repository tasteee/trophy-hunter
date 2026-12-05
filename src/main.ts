/// <reference types="@tasteee/zest/svelte" />

import { mount } from 'svelte'
import '@tasteee/zest/ink.css'
import '@tasteee/zest/fonts.css'
import '@tasteee/zest/z-alert-dialog'
import '@tasteee/zest/z-button'
import '@tasteee/zest/z-card'
import '@tasteee/zest/z-dialog'
import '@tasteee/zest/z-display'
import '@tasteee/zest/z-eyebrow'
import '@tasteee/zest/z-kbd'
import '@tasteee/zest/z-link'
import '@tasteee/zest/z-text'
import App from './App.svelte'
import './game.css'

mount(App, { target: document.getElementById('app')! })
