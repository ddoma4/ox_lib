import { describe, expect, test } from "bun:test";
import { compile } from "../files/lua2js/codegen.ts";
import { createRuntime, run } from "../files/lua2js/runtime.ts";
// @ts-ignore no types
import fengari from "fengari";

const { lua, lauxlib, lualib, to_luastring } = fengari;

/** Runs a snippet with a `out(...)` collector in the compiled runtime. */
async function ours(src: string, host: any = {}): Promise<string[]> {
  const $ = createRuntime(host);
  const lines: string[] = [];
  $.E.set("out", $.lua("out", (...a: any[]) => { lines.push(a.map($.tostring).join(" ")); }));
  const f = new Function(`return ${compile(src, "test")}`)()($, $.E);
  await run($.call(f, []));
  return lines;
}

/** The same snippet in a real Lua VM. */
function reference(src: string): string[] {
  const L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  const code = `local _o={} function out(...) local p={} for i=1,select('#',...) do p[i]=tostring((select(i,...))) end _o[#_o+1]=table.concat(p,' ') end ${src}\nreturn table.concat(_o,'\\n')`;
  if (lauxlib.luaL_dostring(L, to_luastring(code)) !== lua.LUA_OK) throw new Error(lua.lua_tojsstring(L, -1));
  const s: string = lua.lua_tojsstring(L, -1);
  return s === "" ? [] : s.split("\n");
}

const same: Record<string, string> = {
  truthiness: "out(0 and 1, '' and 2, nil or 3, false or 4, not 0, not nil) if 0 then out('zero') end",
  "multiple returns": "local function f() return 1,2,3 end out(f()) out((f())) out(f(), 9) local t={f(),f()} out(#t) local a,b,c,d=f() out(a,b,c,d)",
  varargs: "local function f(a,...) local n=select('#',...) return n, ... end out(f(1,nil,3,nil)) out(select(-1,1,2,3))",
  "closures in loops": "local t={} for i=1,3 do t[i]=function() i=i+1 return i end end out(t[1](),t[1](),t[2](),t[3]())",
  "numeric for": "for i=10,1,-3 do out(i) end for i=1,0 do out('never') end for i=1,3 do local j=i i=9 out(j) end",
  goto: "for i=1,4 do if i%2==0 then goto continue end out(i) ::continue:: end",
  "repeat scope": "local i=0 repeat local done=i>=2 i=i+1 until done out(i)",
  "nested break": "for i=1,3 do for j=1,3 do if j==2 then break end out(i,j) end end",
  metatables: "local V={} V.__index=V V.__add=function(a,b) return setmetatable({x=a.x+b.x},V) end V.__eq=function(a,b) return a.x==b.x end V.__lt=function(a,b) return a.x<b.x end V.__call=function(s,y) return s.x*y end V.__len=function() return 42 end V.__concat=function(a,b) return 'cat' end V.__tostring=function(s) return 'V'..s.x end function V:get() return self.x end local a,b=setmetatable({x=1},V),setmetatable({x=2},V) out((a+b):get(), a==b, a<b, a>b, a(5), #a, a..'x', tostring(b))",
  "index function": "local t=setmetatable({}, {__index=function(t,k) return k..'!' end, __newindex=function(t,k,v) rawset(t,k,v*2) end}) out(t.foo) t.n=4 out(t.n)",
  inheritance: "local A={} A.__index=A function A.hi() return 'A' end local B=setmetatable({}, A) B.__index=B local o=setmetatable({}, B) out(o.hi())",
  "remove while iterating": "local t={a=1,b=2,c=3,d=4} for k in pairs(t) do t[k]=nil end out(next(t))",
  "table functions": "local t={3,1,2} table.sort(t) out(table.concat(t,',')) table.insert(t,1,9) table.insert(t,7) out(table.concat(t,',')) out(table.remove(t,1), table.remove(t), #t) table.sort(t,function(a,b) return a>b end) out(table.unpack(t))",
  "array and hash": "local t={} t[3]='c' t[2]='b' t[1]='a' out(#t, t[3]) t[#t]=nil out(#t) t[#t+1]='z' out(t[3])",
  "string methods": "out(('%5d|%-5s|%05.1f|%x|%q|%g|%s'):format(42,'ab',3.14159,255,'a\"b',0.1,nil)) out(('hello'):sub(2,-2), ('hello'):sub(-3), ('x'):rep(3,','), ('abc'):upper(), ('abc'):byte(1,-1))",
  patterns: "out(('key = value'):match('^(%w+)%s*=%s*(%w+)$')) out(('a,b,,c'):gsub(',', ';')) out(('hello world'):gsub('o', {o='0'})) out(('abc'):gsub('%w', '%0%0')) out(('f(a(b)c)d'):match('%b()')) out(('  trim '):match('^%s*(.-)%s*$')) out(('THE (quick) fox'):find('%((%a+)%)')) for k,v in ('a=1, b=2'):gmatch('(%w+)=(%w+)') do out(k,v) end out(('abc'):find('b',1,true)) out(('x'):gsub('', '-'))",
  "frontier and position": "out(('THE (quick) fox'):gsub('%f[%a]%a+', string.lower)) out(('hello'):find('()ll()'))",
  arithmetic: "out(7//2, -7//2, 7%3, -7%3, 7%-3, 2^10, 1/4, 10//0.3) out(0xff, 1e3//1|0, 5&3, 5|3, 5~3, ~0, 1<<4, 256>>4)",
  "64-bit": "out(0xFFFFFFFF & -1, 0x80000000|1, 1<<40)",
  comparison: "out(1=='1', 'a'<'b', 1<2, 'Z'<'a', nil==false)",
  pcall: "out(pcall(error,{})==false) out(select(2,pcall(error,'x',0))) local ok,e=pcall(function() local x=nil; return x.y end) out(ok) out(xpcall(function() error('e',0) end, function(m) return m..'!' end))",
  tonumber: "out(tonumber('0x10'), tonumber(' 5 '), tonumber('5x'), tonumber('ff',16), tonumber('8',8), tonumber(''), tonumber('1e2')//1|0)",
  "numeric strings": "out('10'+5, '3'*'4', 10 ..'')",
  "evaluation order": "local s='' local function f(x) s=s..x return x end local t={} t[f('a')],t[f('b')]=f('c'),f('d') out(s) out((f('1')>f('0')), s)",
  "swap and shadow": "local a,b=1,2 a,b=b,a out(a,b) local a=a+1 out(a) do local a=9 end out(a)",
  recursion: "local function fib(n) if n<2 then return n end return fib(n-1)+fib(n-2) end out(fib(15))",
  "long strings": "out([[a\nb]]) out([==[x]]y]==]) --[[ no ]] out('\\65\\x42\\z   C')",
  "number format": "out(0.1+0.2, 1/3, 1e100, 123456789012, -0.5, 2^53)",
};

describe("same output as a real Lua VM", () => {
  // The reference is Lua 5.3 with 32-bit integers, and prints whole floats as 1.0.
  const floats = (l: string[]) => l.map((s) => s.replace(/(-?\d+)\.0(?!\d)/g, "$1"));
  for (const [name, src] of Object.entries(same)) {
    if (name === "64-bit" || name === "number format") continue;
    test(name, async () => expect(floats((await ours(src)).join("\n").split("\n"))).toEqual(floats(reference(src))));
  }
});

describe("values the 32-bit reference cannot show", () => {
  test("64-bit integers", async () => expect(await ours(same["64-bit"]!)).toEqual(["4294967295 2147483649 1099511627776"]));
  test("number format", async () => expect(await ours(same["number format"]!)).toEqual(["0.3 0.33333333333333 1e+100 123456789012 -0.5 9007199254740992"]));
});

describe("CfxLua", () => {
  const cases: [string, string, string[]][] = [
    ["compound assignment", "local t={n=1} t.n+=2 t.n*=5 local s='a' s..='b' out(t.n,s)", ["15 ab"]],
    ["compound evaluates its target once", "local n=0 local t={1} local function i() n+=1 return 1 end t[i()]+=5 out(t[1],n)", ["6 1"]],
    ["safe navigation", "local a out(a?.b) a={b={c=1}} out(a?.b?.c, a?['b'].c)", ["nil", "1 1"]],
    ["hash literal", "out(`adder`, `ADDER`)", ["-1216765807 -1216765807"]],
    ["vectors", "local v=vec3(1,2,3) out(v.x, #vec(3,4), (v+v).z, v*2, v==vec3(1,2,3), type(v), v.xy)", ["1 5 6 vector3(2, 4, 6) true vector3 vector2(1, 2)"]],
    ["quaternion rotation", "local r=quat(90,vec3(0,0,1))*vec3(1,0,0) out(math.floor(r.x+0.5), math.floor(r.y+0.5))", ["0 1"]],
    ["close runs on every exit", "local mt={__close=function(s) out('close',s.n) end} local function f(e) local x <close> = setmetatable({n=e},mt) if e==2 then error('boom',0) end return 'ret' end out(f(1)) out(pcall(f,2))", ["close 1", "ret", "close 2", "false boom"]],
    ["table helpers", "out(table.type({}),table.type({1}),table.type({a=1}),table.type({1,a=1})) out(string.strsplit(' ', 'a b c'))", ["empty array hash mixed", "a b c"]],
    ["block comments", "out(1) /* out(2) */ out(3)", ["1", "3"]],
    ["runtime load", "local f=load('return ...*2') out(f(21)) out(load('x ='))", ["42", "nil (load):1: <name> expected near '<eof>'"]],
  ];
  for (const [name, src, expected] of cases) test(name, async () => expect(await ours(src)).toEqual(expected));
});

describe("suspending", () => {
  const host = { Wait: undefined };
  test("yields through pcall, loops and nested calls", async () => {
    const $ = createRuntime(host);
    const lines: any[] = [];
    $.E.set("out", $.lua("out", (v: any) => { lines.push(v); }));
    $.E.set("Wait", $.luaMulti("Wait", function* (ms: number) { yield ms; return []; }));
    const src = "local function w(x) Wait(1) if x==2 then error('two',0) end return x end for i=1,3 do local ok,v=pcall(w,i) out(tostring(ok)..tostring(v)) end";
    const r = run($.call(new Function(`return ${compile(src, "t")}`)()($, $.E), []));
    expect(r).toBeInstanceOf(Promise);
    await r;
    expect(lines).toEqual(["true1", "falsetwo", "true3"]);
  });
  test("awaits an async function reference from another resource", async () => {
    const $ = createRuntime(host);
    const f = new Function(`return ${compile("local cb=... return cb({1,2}) + 1", "t")}`)()($, $.E);
    const got: any[] = [];
    expect(await f(async (a: any) => { got.push(a); return 41; })).toBe(42);
    expect(got).toEqual([[1, 2]]);
  });
});

describe("boundary", () => {
  const evalLua = (src: string, host: any, natives = {}) => {
    const $ = createRuntime(host, { natives });
    return new Function(`return ${compile(src, "t")}`)()($, $.E)();
  };
  test("natives: vectors, tuples, booleans, spread arguments", () => {
    const seen: any[] = [];
    const host = {
      GetPos: () => [1, 2, 3], GetPair: () => [1, [4, 5, 6]], IsIt: () => 0, SetPos: (...a: any[]) => { seen.push(a); },
    };
    const natives = { GetPos: "v", GetPair: ["b", "v"], IsIt: "b" };
    expect(evalLua("local ok,v=GetPair() SetPos(7,GetPos(),nil) return {GetPos().y, ok, v.z, IsIt()}", host, natives)).toEqual([2, true, 6, false]);
    expect(seen).toEqual([[7, 1, 2, 3, null]]);
  });
  test("a native returning 0 or an empty string stays truthy", () =>
    expect(evalLua("return {Zero() and 'y' or 'n', Empty() and 'y' or 'n'}", { Zero: () => 0, Empty: () => "" })).toEqual(["y", "y"]));
  test("tables become arrays or objects, and holes become null", () =>
    expect(evalLua("return {{1,nil,3},{a={}},{[5]='x'}}", {})).toEqual([[1, null, 3], { a: [] }, { "5": "x" }]));
  test("bare vectors from other resources keep .x", () => {
    const $ = createRuntime({});
    const f = new Function(`return ${compile("local p=... return p.pos.z", "t")}`)()($, $.E);
    expect(f({ pos: [1, 2, 3] })).toBe(3);
  });
});
