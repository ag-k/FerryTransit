export const serviceStatusGroups = ['oki-kisen', 'dozen'] as const
export const serviceStatusLanguages = ['ja', 'en'] as const

export type ServiceStatusGroup = typeof serviceStatusGroups[number]
export type ServiceStatusLanguage = typeof serviceStatusLanguages[number]

export const serviceStatusChannel = 'service-status'

export const getServiceStatusTopic = (group: ServiceStatusGroup, language: ServiceStatusLanguage) =>
  `service-status-${group}-${language}`
