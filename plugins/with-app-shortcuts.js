// Adds the App Shortcuts (Siri, Spotlight, the Shortcuts app, the Action
// button: plugins/app-shortcuts) to the iOS app target, and only to it: an
// app has one App Shortcuts provider, so it can't go in targets/widgets/
// _shared, which the widget extension compiles too.

const fs = require("node:fs");
const path = require("node:path");
const {
  IOSConfig,
  withDangerousMod,
  withXcodeProject,
} = require("expo/config-plugins");

const FILES = [
  { name: "AppShortcuts.swift", source: true },
  { name: "AppShortcuts.xcstrings", source: false },
];
const SOURCE_DIR = path.join(__dirname, "app-shortcuts");

/** @type {import('expo/config-plugins').ConfigPlugin} */
const withAppShortcuts = (config) => {
  config = withDangerousMod(config, [
    "ios",
    (config) => {
      const projectName = IOSConfig.XcodeUtils.getProjectName(
        config.modRequest.projectRoot,
      );
      const target = path.join(config.modRequest.platformProjectRoot, projectName);
      for (const file of FILES) {
        fs.copyFileSync(path.join(SOURCE_DIR, file.name), path.join(target, file.name));
      }
      return config;
    },
  ]);

  return withXcodeProject(config, (config) => {
    const project = config.modResults;
    const projectName = IOSConfig.XcodeUtils.getProjectName(
      config.modRequest.projectRoot,
    );
    // The app itself, never the widget extension.
    const targetUuid = IOSConfig.XcodeUtils.getApplicationNativeTarget({
      project,
      projectName,
    }).uuid;
    for (const file of FILES) {
      const filepath = `${projectName}/${file.name}`;
      if (project.hasFile(filepath)) continue;
      if (file.source) {
        IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
          filepath,
          groupName: projectName,
          project,
          targetUuid,
        });
      } else {
        IOSConfig.XcodeUtils.addResourceFileToGroup({
          filepath,
          groupName: projectName,
          isBuildFile: true,
          project,
          targetUuid,
        });
      }
    }
    return config;
  });
};

module.exports = withAppShortcuts;
