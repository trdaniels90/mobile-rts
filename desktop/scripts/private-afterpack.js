// afterPack hook for the private side-by-side app (private-builder.json). Sets the exe's icon and version details with resedit,
// a pure-JavaScript resource editor, so a Windows build made on Linux needs no wine for rcedit (signAndEditExecutable is off).
// resedit is not a dependency: install it for the build with `npm i --no-save resedit@2`.
const fs = require('fs');
const path = require('path');
module.exports = async function (ctx) {
  if (ctx.electronPlatformName !== 'win32') return;
  const { NtExecutable, NtExecutableResource, Data, Resource } = require('resedit');
  const pkg = ctx.packager.appInfo;
  const exe = path.join(ctx.appOutDir, pkg.productFilename + '.exe');
  const ico = path.join(ctx.packager.info.projectDir, ctx.packager.info.config.directories.output, '.icon-ico', 'icon.ico');
  const ver = pkg.version.split('.').map(Number).concat([0, 0, 0, 0]).slice(0, 4);
  const bin = NtExecutable.from(fs.readFileSync(exe), { ignoreCert: true });
  const res = NtExecutableResource.from(bin);
  if (fs.existsSync(ico)) {
    const icon = Data.IconFile.from(fs.readFileSync(ico));
    const groups = Resource.IconGroupEntry.fromEntries(res.entries);
    Resource.IconGroupEntry.replaceIconsForResource(res.entries, groups.length ? groups[0].id : 1, groups.length ? groups[0].lang : 1033, icon.icons.map((i) => i.data));
  }
  const vis = Resource.VersionInfo.fromEntries(res.entries);
  const vi = vis[0] || Resource.VersionInfo.createEmpty();
  vi.setFileVersion(...ver, 1033);
  vi.setProductVersion(...ver, 1033);
  vi.setStringValues({ lang: 1033, codepage: 1200 }, {
    ProductName: pkg.productName, FileDescription: pkg.productName + ' (private build)', InternalName: pkg.productName,
    OriginalFilename: pkg.productFilename + '.exe', CompanyName: 'trdaniels90', LegalCopyright: 'Copyright \u00a9 2026 trdaniels90', FileVersion: ver.join('.'), ProductVersion: ver.join('.'),
  });
  vi.outputToResourceEntries(res.entries);
  res.outputResource(bin);
  fs.writeFileSync(exe, Buffer.from(bin.generate()));
  console.log('  • private afterPack: icon and version set on', path.basename(exe), ver.join('.'));
};
