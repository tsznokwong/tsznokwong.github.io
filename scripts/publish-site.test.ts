// @vitest-environment node
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = fileURLToPath(new URL("./publish-site.sh", import.meta.url));

let dir: string;
let remote: string;
let env: NodeJS.ProcessEnv;

const git = (...args: string[]): string => {
  const result = spawnSync("git", args, { encoding: "utf8", env });
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")}: ${result.stderr}`);
  }
  return result.stdout.trim();
};

const write = (root: string, files: Record<string, string>): void => {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
};

const build = (files: Record<string, string>): void => {
  rmSync(join(dir, "build"), { recursive: true, force: true });
  write(join(dir, "build"), files);
};

const publish = (extra: Record<string, string> = {}) =>
  spawnSync("bash", [SCRIPT, join(dir, "build")], {
    encoding: "utf8",
    env: { ...env, SITE_REMOTE: remote, SITE_BRANCH: "main", ...extra },
  });

const published = (): string[] =>
  git("-C", remote, "ls-tree", "-r", "--name-only", "main").split("\n").sort();
const commits = (): number => Number(git("-C", remote, "rev-list", "--count", "main"));

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "publish-site-"));
  // Neither the machine's git settings (signing, hooks) nor a caller's repo apply.
  env = { PATH: process.env.PATH, HOME: dir, TMPDIR: dir, GIT_CONFIG_NOSYSTEM: "1" };
  remote = join(dir, "remote.git");
  git("init", "-q", "--bare", "-b", "main", remote);
  const seed = join(dir, "seed");
  git("init", "-q", "-b", "main", seed);
  write(seed, { "index.html": "old", "assets/old.js": "old", "pdf/cv.pdf": "same" });
  git("-C", seed, "add", "-A");
  git("-C", seed, "-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "seed");
  git("-C", seed, "push", "-q", remote, "main");
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("publish-site.sh", () => {
  it("replaces the branch's files with the build, in one new commit", () => {
    build({ "index.html": "new", "assets/new.js": "new", "pdf/cv.pdf": "same" });
    const result = publish();
    expect(result.stderr).not.toMatch(/fatal|error/i);
    expect(result.status).toBe(0);
    expect(published()).toEqual(["assets/new.js", "index.html", "pdf/cv.pdf"]);
    expect(git("-C", remote, "show", "main:index.html")).toBe("new");
    expect(commits()).toBe(2);
    expect(git("-C", remote, "log", "-1", "--format=%an|%s", "main")).toBe(
      "GitHub Actions|chore: deploy changes",
    );
  });

  it("succeeds without a commit when the site already has this build", () => {
    build({ "index.html": "old", "assets/old.js": "old", "pdf/cv.pdf": "same" });
    expect(publish().status).toBe(0);
    expect(commits()).toBe(1);
  });

  it.each([
    ["is missing", () => rmSync(join(dir, "build"), { recursive: true, force: true })],
    ["has no index.html", () => build({ "assets/new.js": "new" })],
  ])("refuses a build that %s and leaves the site alone", (_, arrange) => {
    arrange();
    const result = publish();
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("index.html");
    expect(commits()).toBe(1);
  });

  // Copied over the clone, a .git/config names commands that git then runs
  // beside the token (core.fsmonitor, for one).
  it.each([".git/config", "assets/.git/config"])("refuses a build that contains %s", (path) => {
    const ran = join(dir, "ran");
    build({ "index.html": "new", [path]: `[core]\n\tfsmonitor = "touch ${ran}; false"\n` });
    const result = publish({ DEPLOY_TOKEN: "test-token-value" });
    expect(existsSync(ran)).toBe(false);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(".git");
    expect(commits()).toBe(1);
  });

  // Git LFS registers a filter like this one on GitHub's runners, and a build
  // could then switch it on with a .gitattributes.
  it.each([
    ["global", ".gitconfig", {}],
    ["system", "system.gitconfig", { GIT_CONFIG_NOSYSTEM: "0" }],
  ])("runs no filter from the machine's %s git config", (_, file, extra) => {
    const ran = join(dir, "ran");
    write(dir, { [file]: `[filter "x"]\n\tclean = "touch ${ran}; cat"\n` });
    build({ "index.html": "new", ".gitattributes": "*.html filter=x\n" });
    const result = publish({ GIT_CONFIG_SYSTEM: join(dir, "system.gitconfig"), ...extra });
    expect(result.status).toBe(0);
    expect(existsSync(ran)).toBe(false);
    expect(git("-C", remote, "show", "main:index.html")).toBe("new");
  });

  it("checks for .git behind a build path that is a symlink", () => {
    build({ "index.html": "new", ".git/config": "" });
    symlinkSync(join(dir, "build"), join(dir, "link"));
    const result = spawnSync("bash", [SCRIPT, join(dir, "link")], {
      encoding: "utf8",
      env: { ...env, SITE_REMOTE: remote, SITE_BRANCH: "main" },
    });
    expect(result.stderr).toContain(".git");
    expect(result.status).not.toBe(0);
    expect(commits()).toBe(1);
  });

  it("gives git the token as a login header for GitHub only", () => {
    build({ "index.html": "new" });
    const real = spawnSync("bash", ["-c", "command -v git"], { encoding: "utf8", env }).stdout.trim();
    const log = join(dir, "git.log");
    write(dir, {
      "bin/git": `#!/bin/sh\necho "$1 $GIT_CONFIG_COUNT $GIT_CONFIG_KEY_0=$GIT_CONFIG_VALUE_0" >> "${log}"\nexec "${real}" "$@"\n`,
    });
    spawnSync("chmod", ["+x", join(dir, "bin/git")]);
    const result = publish({ DEPLOY_TOKEN: "abc", PATH: `${join(dir, "bin")}:${env.PATH}` });
    expect(result.status).toBe(0);
    const encoded = Buffer.from("x-access-token:abc").toString("base64");
    const header = `1 http.https://github.com/.extraheader=AUTHORIZATION: basic ${encoded}`;
    const calls = readFileSync(log, "utf8").split("\n");
    expect(calls).toContain(`clone ${header}`);
    expect(calls).toContain(`push ${header}`);
  });

  it("fails when the push is refused", () => {
    const hook = join(remote, "hooks/pre-receive");
    write(remote, { "hooks/pre-receive": "#!/bin/sh\nexit 1\n" });
    spawnSync("chmod", ["+x", hook]);
    build({ "index.html": "new" });
    expect(publish().status).not.toBe(0);
    expect(commits()).toBe(1);
  });

  it("never prints the token or writes it to disk", () => {
    build({ "index.html": "new" });
    const token = "test-token-value";
    const encoded = Buffer.from(`x-access-token:${token}`).toString("base64");
    const result = publish({ DEPLOY_TOKEN: token, WORK_DIR: join(dir, "kept") });
    expect(result.status).toBe(0);
    // The mask line is how GitHub learns to hide the encoded form in logs.
    expect(result.stdout).toContain(`::add-mask::${encoded}\n`);
    const printed = (result.stdout + result.stderr).replace(`::add-mask::${encoded}`, "");
    expect(printed).not.toContain(token);
    expect(printed).not.toContain(encoded);
    expect(existsSync(join(dir, "kept/.git/config"))).toBe(true);
    const config = readFileSync(join(dir, "kept/.git/config"), "utf8");
    expect(config).not.toContain(token);
    expect(config).not.toContain(encoded);
  });
});
