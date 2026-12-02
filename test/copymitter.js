import {once} from 'node:events';
import fs from 'node:fs';
import {
    rm,
    copyFile,
    mkdir,
} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {
    join,
    basename,
    dirname,
} from 'node:path';
import {fileURLToPath} from 'node:url';
import {rimraf} from 'rimraf';
import {test} from 'supertape';
import {tryCatch} from 'try-catch';
import wait from '@iocmd/wait';
import {
    read,
    readStat,
    remove,
} from 'redzip';
import {pullout} from 'pullout';
import {copymitter, _nextFile} from '../lib/copymitter.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const temp = () => {
    return fs.mkdtempSync(join(tmpdir(), `copymitter-`));
};

test('file: no args', (t) => {
    const [error] = tryCatch(copymitter);
    
    t.equal(error.message, 'from should be a string!', 'should throw when no args');
    t.end();
});

test('file: no to', (t) => {
    const [error] = tryCatch(copymitter, 'hello');
    
    t.equal(error.message, 'to should be a string!', 'should throw when no to');
    t.end();
});

test('file: no files', (t) => {
    const [e] = tryCatch(copymitter, '/hello', '/world');
    
    t.equal(e.message, 'files should be an array!', 'should throw when no args');
    t.end();
});

test('file: error EACESS', async (t) => {
    const cp = copymitter(__dirname, '/', [
        basename(__filename),
    ]);
    
    const [error] = await once(cp, 'error');
    
    t.ok(error, error.message);
    t.end();
});

test('file: error EACESS: abort', async (t) => {
    const cp = copymitter(__dirname, '/', [
        basename(__filename),
    ]);
    
    const abort = cp.abort.bind(cp);
    
    await once(cp, 'error');
    
    await Promise.all([
        once(cp, 'abort'),
        wait(abort, 1000),
    ]);
    
    t.pass(`should emit 'abort'`);
    t.end();
});

test('directory: error EACESS', async (t) => {
    const from = new URL('..', import.meta.url).pathname;
    const name = 'package.json';
    const cp = copymitter(from, '/', [name]);
    
    const [error] = await once(cp, 'error');
    
    t.ok(error, error.message);
    t.end();
});

test('copymitter: pause/continue', async (t) => {
    const from = new URL('..', import.meta.url).pathname;
    const to = temp();
    const name = 'lib';
    
    await mkdir(to, {
        recursive: true,
    });
    
    const cp = copymitter(from, to, [name]);
    
    const pause = cp.pause.bind(cp);
    
    await Promise.all([
        once(cp, 'pause'),
        wait(pause),
    ]);
    
    const continue_ = cp.continue.bind(cp);
    
    await Promise.all([
        once(cp, 'end'),
        wait(continue_),
    ]);
    rimraf.sync(to);
    
    t.pass('should emit pause');
    t.end();
});

test('copy 1 file: to: src', async (t) => {
    const from = new URL('../lib/', import.meta.url).pathname;
    const to = temp();
    const name = basename(__filename);
    const cp = copymitter(from, to, [name]);
    
    const [[], [src]] = await Promise.all([
        once(cp, 'progress'),
        once(cp, 'file'),
    ]);
    
    const fromFull = join(from, name);
    
    await rm(to, {
        force: true,
        recursive: true,
    });
    
    t.equal(src, fromFull, 'file paths should be equal');
    t.end();
});

test('copy 1 file: to: dest', async (t) => {
    const from = new URL('../lib/', import.meta.url).pathname;
    const to = temp();
    const name = basename(__filename);
    const cp = copymitter(from, to, [name]);
    
    const [[progress], [, dest]] = await Promise.all([
        once(cp, 'progress'),
        once(cp, 'file'),
    ]);
    
    const full = join(to, name);
    
    await rm(to, {
        recursive: true,
        force: true,
    });
    
    t.equal(dest, full, 'file paths should be equal');
    t.equal(progress, 100, 'progress');
    t.end();
}, {
    checkAssertionsCount: false,
});

test('copy 1 file: to (error: ENOENT, create dir error)', async (t) => {
    const from = new URL('..', import.meta.url).pathname;
    const to = temp();
    const name = 'lib';
    
    let was = false;
    const write = () => {
        if (was)
            throw Error('NOT EEXIST');
        
        was = true;
    };
    
    const cp = copymitter(from, to, [name], {
        write,
    });
    
    const [error] = await once(cp, 'error');
    
    cp.abort();
    
    rimraf.sync(to);
    
    t.ok(error, 'should be error: ' + error.message);
    t.end();
});

test('copy 1 file: to (directory exist)', async (t) => {
    const from = new URL('..', import.meta.url).pathname;
    const to = temp();
    const name = 'lib';
    
    await mkdir(to, {
        recursive: true,
    });
    
    const cp = copymitter(from, to, [name]);
    const [n] = await once(cp, 'progress');
    
    if (n === 100)
        t.pass('should equal');
    
    await once(cp, 'end');
    
    await rm(to, {
        recursive: true,
        force: true,
    });
    
    t.end();
});

test('copy 1 file: to (directory exist, error mkdir)', async (t) => {
    const from = new URL('..', import.meta.url).pathname;
    const to = temp();
    const name = 'lib';
    
    let was = false;
    const write = () => {
        if (was)
            throw Error('NOT EEXIST');
        
        was = true;
    };
    
    await mkdir(join(to, 'lib', 'copymitter.js'), {
        recursive: true,
    });
    
    const cp = copymitter(from, to, [name], {
        write,
    });
    
    const [[error]] = await Promise.all([
        once(cp, 'error'),
    ]);
    
    rimraf.sync(to);
    
    t.ok(error, 'should be error: ' + error.message);
    t.end();
});

test('copy 1 file: from', async (t) => {
    const from = new URL('../lib/', import.meta.url).pathname;
    const to = temp();
    const name = basename(__filename);
    const cp = copymitter(from, to, [name]);
    
    const [[file], []] = await Promise.all([
        once(cp, 'file'),
        once(cp, 'progress'),
        once(cp, 'end'),
    ]);
    
    const full = join(from, name);
    const dataFile = fs.readFileSync(file, 'utf8');
    const dataFull = fs.readFileSync(full, 'utf8');
    
    t.equal(dataFile, dataFull, 'files data should be equal');
    fs.unlinkSync(join(to, name));
    
    rimraf.sync(to);
    t.end();
});

test('copy 1 file: from: mode', async (t) => {
    const from = new URL('../lib/', import.meta.url).pathname;
    const to = temp();
    const name = basename(__filename);
    const cp = copymitter(from, to, [name]);
    
    const [[file], []] = await Promise.all([
        once(cp, 'file'),
        once(cp, 'progress'),
        once(cp, 'end'),
    ]);
    
    const full = join(from, name);
    
    const statFile = fs.statSync(file);
    const statFull = fs.statSync(full);
    
    fs.unlinkSync(join(to, name));
    rimraf.sync(to);
    
    t.equal(statFile.mode, statFull.mode, 'fils mode should be equal');
    t.end();
});

test('copy 1 file: zip: emit file', async (t) => {
    const from = join(__dirname, 'fixture', 'hello.zip');
    const to = temp();
    const name = 'hello.txt';
    const cp = copymitter(from, to, [name]);
    
    const [result] = await once(cp, 'file');
    const expected = join(from, name);
    
    t.equal(result, expected, 'files data should be equal');
    t.end();
});

test('copy 1 file: from zip', async (t) => {
    const from = join(__dirname, 'fixture', 'hello.zip');
    const to = temp();
    const name = 'hello.txt';
    const cp = copymitter(from, to, [name]);
    
    await once(cp, 'end');
    
    const source = join(from, name);
    const dest = join(to, name);
    
    const streamSource = await read(source);
    const streamDest = await read(dest);
    
    const dataSource = await pullout(streamSource);
    const dataDest = await pullout(streamDest);
    
    await remove(join(to, name));
    
    t.equal(dataDest, dataSource, 'files data should be equal');
    t.end();
});

test('copy 1 file: to zip', async (t) => {
    const from = new URL('fixture', import.meta.url).pathname;
    const to = join(temp(), 'remove-me.zip');
    const name = 'hello.txt';
    
    await copyFile(join(from, 'hello.zip'), to);
    
    const cp = copymitter(from, to, [name]);
    
    await once(cp, 'end');
    
    const source = join(from, name);
    const dest = join(to, name);
    
    const streamSource = await read(source);
    const streamDest = await read(dest);
    
    const dataSource = await pullout(streamSource);
    const dataDest = await pullout(streamDest);
    
    await rm(to, {
        recursive: true,
        force: true,
    });
    
    t.equal(dataDest, dataSource, 'files data should be equal');
    t.end();
});

test('copy 1 file: mode', async (t) => {
    const from = new URL('fixture', import.meta.url).pathname;
    const to = temp();
    const name = 'hello.zip';
    const cp = copymitter(from, to, [name]);
    
    await once(cp, 'end');
    
    const source = join(from, name);
    const dest = join(to, name);
    
    const statSource = await readStat(source);
    const statDest = await readStat(dest);
    
    await remove(dest);
    
    t.equal(statDest.mode, statSource.mode, 'fils mode should be equal');
    t.end();
});

test('copy 1 file: date', async (t) => {
    const from = new URL('fixture', import.meta.url).pathname;
    const to = temp();
    const name = 'hello.zip';
    const cp = copymitter(from, to, [name]);
    
    await once(cp, 'end');
    
    const source = join(from, name);
    const dest = join(to, name);
    
    const statSource = await readStat(source);
    const statDest = await readStat(dest);
    
    await remove(dest);
    
    t.deepEqual(statDest.date, statSource.date);
    t.end();
});

test('copymitter: copy 1 directory: date', async (t) => {
    const from = new URL('fixture', import.meta.url).pathname;
    const to = temp();
    
    await mkdir(join(from, 'empty-directory'), {
        recursive: true,
    });
    
    const name = 'empty-directory';
    const cp = copymitter(from, to, [name]);
    
    await once(cp, 'end');
    
    const source = join(from, name);
    const dest = join(to, name);
    
    const statSource = await readStat(source);
    const statDest = await readStat(dest);
    
    await remove(dest);
    
    t.deepEqual(statDest.date, statSource.date);
    t.end();
});

test('copy 1 file: from: symlink', async (t) => {
    const from = new URL('fixture', import.meta.url).pathname;
    const to = temp();
    const name = 'symlink';
    const cp = copymitter(from, to, [name]);
    
    await once(cp, 'end');
    
    const source = join(from, name);
    const dest = join(to, name);
    
    const streamSource = await read(source);
    const streamDest = await read(dest);
    
    const dataSource = await pullout(streamSource);
    const dataDest = await pullout(streamDest);
    
    await remove(join(to, name));
    
    t.equal(dataDest, dataSource, 'files data should be equal');
    t.end();
});

test('copy 1 file: from: symlink: mode', async (t) => {
    const from = new URL('fixture', import.meta.url).pathname;
    const to = temp();
    const name = 'symlink';
    const cp = copymitter(from, to, [name]);
    
    await once(cp, 'end');
    
    const source = join(from, name);
    const dest = join(to, name);
    
    const statSource = await readStat(source);
    const statDest = await readStat(dest);
    
    await rm(to, {
        recursive: true,
        force: true,
    });
    
    t.equal(statDest.mode, statSource.mode, 'files mode should be equal');
    t.end();
});

test('copy directories: exist', async (t) => {
    const to = temp();
    const from = join(__dirname);
    const name = basename(__filename);
    const names = [name];
    const cp = copymitter(from, to, names);
    
    await once(cp, 'end');
    
    const dir = join(to, name);
    const stat = fs.statSync(dir);
    
    await rm(to, {
        force: true,
        recursive: true,
    });
    
    t.ok(stat, 'should copy dir');
    t.end();
});

test('copy directories: error', async (t) => {
    const from = new URL('fixture', import.meta.url).pathname;
    const dir = join(__dirname, 'fixture', 'empty-directory');
    
    await mkdir(dir, {
        recursive: true,
    });
    const cp = copymitter(from, '/', [
        'empty-directory',
    ]);
    
    const [error] = await once(cp, 'error');
    
    t.ok(error, 'should emit error');
    t.end();
});

test('copy directories: emit: dest', async (t) => {
    const from = new URL('..', import.meta.url).pathname;
    const to = temp();
    const name = basename(__dirname);
    const names = [name];
    const cp = copymitter(from, to, names);
    
    const [dest] = await Promise.all([
        once(cp, 'directory'),
        once(cp, 'end'),
    ]);
    
    rimraf.sync(to);
    
    t.ok(dest, 'should emit "dest"');
    t.end();
});

test('file: error ENOENT', async (t) => {
    const from = '/';
    const to = temp();
    
    const cp = copymitter(from, to, [
        Math
            .random()
            .toString(),
    ]);
    
    const [[error]] = await Promise.all([
        once(cp, 'error'),
    ]);
    
    rimraf.sync(to);
    
    t.equal(error.code, 'ENOENT', error.message);
    t.end();
});

test('copymitter: copy empty file: from', async (t) => {
    const from = new URL('fixture', import.meta.url).pathname;
    const to = temp();
    const name = 'empty.txt';
    const cp = copymitter(from, to, [name]);
    
    const [[progress]] = await Promise.all([
        once(cp, 'progress'),
        once(cp, 'end'),
    ]);
    
    await rm(to, {
        recursive: true,
        force: true,
    });
    
    t.equal(progress, 100);
    t.end();
});

test('compymitter: copy nested', async (t) => {
    const from = new URL('fixture', import.meta.url).pathname;
    const to = temp();
    const name = 'nested';
    const cp = copymitter(from, to, [name]);
    
    const [[progress]] = await Promise.all([
        once(cp, 'progress'),
        once(cp, 'end'),
    ]);
    
    await rm(to, {
        recursive: true,
        force: true,
    });
    
    t.equal(progress, 100);
    t.end();
});

test('compymitter: nextFile: use shift for correct order', (t) => {
    const name = _nextFile(['hello', 'world']);
    
    t.equal(name, 'hello');
    t.end();
});
