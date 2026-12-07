import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './locales/en.json'
import ml from './locales/ml.json'
import { BRAND } from './brand.js'

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ml: { translation: ml } },
  lng: localStorage.getItem(`${BRAND.storagePrefix}_lang`) || 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

i18n.on('languageChanged', (lng) => {
  localStorage.setItem(`${BRAND.storagePrefix}_lang`, lng)
})

export default i18n
