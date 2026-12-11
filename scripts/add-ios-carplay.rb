#!/usr/bin/env ruby
# CarPlay's files in the Xcode project (docs/carplay-plan.md): the module
# and the car's scene, in the app target.
#
# The entitlement is in PrayerApp.entitlements since Apple granted it
# (2026-12-11). Before that it was in a file of its own that only the
# Simulator's Debug builds were signed with; this takes that file's
# reference and build setting out of a project that still has them.
#   ruby scripts/add-ios-carplay.rb
# Idempotent: what is already there is left alone.
require 'xcodeproj'

SOURCES = %w[MihrabCarPlay.swift MihrabCarPlay.mm CarPlaySceneDelegate.swift].freeze
OLD_ENTITLEMENTS = 'PrayerApp/PrayerApp-CarPlay.entitlements'
OLD_SIMULATOR_KEY = 'CODE_SIGN_ENTITLEMENTS[sdk=iphonesimulator*]'

project = Xcodeproj::Project.open(File.join(__dir__, '..', 'ios', 'PrayerApp.xcodeproj'))
target = project.targets.find { |t| t.name == 'PrayerApp' } or abort('no target PrayerApp')
# The group is named PrayerApp and has no path of its own: its files say "PrayerApp/…".
group = project.main_group.children.find { |c| c.respond_to?(:name) && c.name == 'PrayerApp' } or abort('no group PrayerApp')

SOURCES.each do |file|
  abort("#{file} is not in ios/PrayerApp/") unless File.exist?(File.join(__dir__, '..', 'ios', 'PrayerApp', file))
  ref = group.files.find { |f| f.path == "PrayerApp/#{file}" } || group.new_reference("PrayerApp/#{file}")
  # Objective-C++, said outright: the type is not guessed for a path with a folder in it.
  ref.last_known_file_type = 'sourcecode.cpp.objcpp' if file.end_with?('.mm')
  next if target.source_build_phase.files_references.include?(ref)
  target.source_build_phase.add_file_reference(ref)
  puts "added #{file} to PrayerApp"
end

if (old = group.files.find { |f| f.path == OLD_ENTITLEMENTS })
  old.remove_from_project
  puts 'removed the reference to PrayerApp-CarPlay.entitlements'
end
target.build_configurations.each do |config|
  next unless config.build_settings.delete(OLD_SIMULATOR_KEY)
  puts "#{config.name}: the Simulator is signed with PrayerApp.entitlements, like everything else"
end
project.save
