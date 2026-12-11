#!/usr/bin/env ruby
# CarPlay's files in the Xcode project (docs/carplay-plan.md):
#   - the module and the car's scene, in the app target;
#   - the Simulator's Debug builds signed with the entitlements file that
#     has Apple's CarPlay audio entitlement. Only those: a device or a
#     Release build asking for an entitlement the team has not been
#     granted cannot be signed.
#   ruby scripts/add-ios-carplay.rb
# Idempotent: what is already there is left alone.
require 'xcodeproj'

SOURCES = %w[MihrabCarPlay.swift MihrabCarPlay.mm CarPlaySceneDelegate.swift].freeze
ENTITLEMENTS = 'PrayerApp-CarPlay.entitlements'
SIMULATOR_KEY = 'CODE_SIGN_ENTITLEMENTS[sdk=iphonesimulator*]'

project = Xcodeproj::Project.open(File.join(__dir__, '..', 'ios', 'PrayerApp.xcodeproj'))
target = project.targets.find { |t| t.name == 'PrayerApp' } or abort('no target PrayerApp')
# The group is named PrayerApp and has no path of its own: its files say "PrayerApp/…".
group = project.main_group.children.find { |c| c.respond_to?(:name) && c.name == 'PrayerApp' } or abort('no group PrayerApp')

(SOURCES + [ENTITLEMENTS]).each do |file|
  abort("#{file} is not in ios/PrayerApp/") unless File.exist?(File.join(__dir__, '..', 'ios', 'PrayerApp', file))
  ref = group.files.find { |f| f.path == "PrayerApp/#{file}" } || group.new_reference("PrayerApp/#{file}")
  # Objective-C++, said outright: the type is not guessed for a path with a folder in it.
  ref.last_known_file_type = 'sourcecode.cpp.objcpp' if file.end_with?('.mm')
  next if file == ENTITLEMENTS
  next if target.source_build_phase.files_references.include?(ref)
  target.source_build_phase.add_file_reference(ref)
  puts "added #{file} to PrayerApp"
end

debug = target.build_configurations.find { |c| c.name == 'Debug' } or abort('no Debug configuration')
wanted = "PrayerApp/#{ENTITLEMENTS}"
unless debug.build_settings[SIMULATOR_KEY] == wanted
  debug.build_settings[SIMULATOR_KEY] = wanted
  puts "Debug, Simulator: signed with #{ENTITLEMENTS}"
end
project.save
