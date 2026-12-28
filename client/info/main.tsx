import { mount } from '../common/mount.tsx'
import { App } from './App.tsx'
import './info.css'
import { reloadWhenIdle } from './reload.ts'

mount(<App />)
reloadWhenIdle()
