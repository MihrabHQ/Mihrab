#!/usr/bin/env ruby
# The Tilawah widget's files in the Xcode project: the card and its buttons in
# the app AND the widget extension (an AudioPlaybackIntent runs in the app only
# when the app has the type), the app's end in the app, the drawing in the
# extension.
#   ruby scripts/add-ios-tilawah-widget.rb
# Idempotent: what is already there is left alone.
require 'xcodeproj'

project = Xcodeproj::Project.open(File.join(__dir__, '..', 'ios', 'PrayerApp.xcodeproj'))
target = ->(name) { project.targets.find { |t| t.name == name } or abort("no target #{name}") }
groups = project.main_group.recursive_children.grep(Xcodeproj::Project::Object::PBXGroup)
# Beside a file that is there already, and named the way it is.
beside = lambda do |neighbour, file|
  known = project.files.find { |f| f.path.to_s.end_with?(neighbour) } or abort("no #{neighbour} in the project")
  path = known.path.sub(neighbour, file)
  group = groups.find { |g| g.files.include?(known) }
  group.files.find { |f| f.path == path } || group.new_reference(path)
end

[
  ['WidgetPayloadV1.swift', 'TilawahCard.swift', %w[PrayerApp PrayerWidgetExtension]],
  ['MihrabCarPlay.swift', 'TilawahWidgetBridge.swift', %w[PrayerApp]],
  ['TasbihWidget.swift', 'TilawahWidget.swift', %w[PrayerWidgetExtension]],
].each do |neighbour, file, names|
  ref = beside.call(neighbour, file)
  abort("#{file} is not on disk: #{ref.real_path}") unless File.exist?(ref.real_path)
  names.each do |name|
    phase = target.call(name).source_build_phase
    next if phase.files_references.include?(ref)
    phase.add_file_reference(ref)
    puts "added #{file} to #{name}"
  end
end
project.save
