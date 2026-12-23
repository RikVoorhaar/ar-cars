import { mount } from 'svelte';
import App from './App.svelte';
import './app.css';
import { trackScreenHeight } from './screenHeight.ts';

const target = document.getElementById('app');
if (!target) throw new Error('#app is missing');
trackScreenHeight();
mount(App, { target });
