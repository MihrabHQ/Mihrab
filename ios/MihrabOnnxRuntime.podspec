# ONNX Runtime for recitation listening on iPhone, iPad and Mac
# (docs/quran-recite-build.md §3.5), from Microsoft's NuGet package.
#
# WHY NOT THE `onnxruntime-objc` POD. Its archives live on
# download.onnxruntime.ai, which since 2026-11-20 serves a certificate for
# *.azureedge.net and, past it, 404s; github.com/microsoft/onnxruntime has
# answered 404 since 2026-11-17. Microsoft still publishes the runtime on
# NuGet, and its package carries the same iOS xcframework (device,
# simulator, Mac Catalyst) the pod did. The package is signed by Microsoft
# Corporation and countersigned by NuGet.org; its SHA-512 matches NuGet's
# catalog (checked 2026-12-07). The SHA-256 below pins every byte.
#
# The Objective-C wrapper the old pod brought is replaced by a few lines of
# Objective-C++ over the C++ API (ios/PrayerApp/MihrabRecite.mm).
#
# A new version: change `version` and the URL, download the .nupkg, check
# its signature and catalog hash as above, and pin its SHA-256 here.
Pod::Spec.new do |s|
  s.name = 'MihrabOnnxRuntime'
  s.version = '1.32.0'
  s.summary = 'ONNX Runtime 1.32.0 (Microsoft, MIT) for Mihrab, from NuGet.'
  s.homepage = 'https://onnxruntime.ai'
  s.license = { :type => 'MIT', :file => 'LICENSE' }
  s.authors = { 'ONNX Runtime' => 'onnxruntime@microsoft.com' }
  s.source = {
    :http => 'https://api.nuget.org/v3-flatcontainer/microsoft.ml.onnxruntime/1.32.0/microsoft.ml.onnxruntime.1.32.0.nupkg',
    :type => :zip,
    :sha256 => 'a9150bc2992cbbb6722070da9910e1ffa989a8bfc67bdd5bb8e745ca755641db',
  }
  # Keep the xcframework, the licence and the notices; drop the rest (Windows,
  # Linux, Android and .NET files) so the pod is the size of what is used.
  s.prepare_command = <<-CMD
    unzip -q -o runtimes/ios/native/onnxruntime.xcframework.zip -d .
    find . -mindepth 1 -maxdepth 1 ! -name onnxruntime.xcframework ! -name LICENSE ! -name ThirdPartyNotices.txt -exec rm -rf {} +
  CMD
  s.platforms = { :ios => '15.1' }
  s.vendored_frameworks = 'onnxruntime.xcframework'
  s.static_framework = true
  s.preserve_paths = ['LICENSE', 'ThirdPartyNotices.txt']
  s.weak_frameworks = 'CoreML'
  s.frameworks = 'CoreFoundation', 'Foundation', 'Network', 'Security', 'SystemConfiguration', 'UIKit'
  # This build of the runtime carries the Core ML provider's own model
  # format code, which needs SQLite and zlib from the system as well.
  s.libraries = 'c++', 'sqlite3', 'z'
end
