Pod::Spec.new do |s|
  s.name           = 'FastAccess'
  s.version        = '1.0.0'
  s.summary        = 'Shares widget data with the Chameleon AI widget extension.'
  s.description    = 'Writes the widget data to the App Group and reloads widgets and controls.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,swift}"
end
