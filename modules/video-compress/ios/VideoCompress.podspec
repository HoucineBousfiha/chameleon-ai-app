Pod::Spec.new do |s|
  s.name           = 'VideoCompress'
  s.version        = '1.0.0'
  s.summary        = 'Re-encodes evidence videos larger than 720p on the device.'
  s.description    = 'AVFoundation export to 1280x720 (H.264 + AAC, MP4), keeping orientation, before the video is fingerprinted and encrypted.'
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
