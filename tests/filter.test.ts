import { describe, it, expect } from "vitest"
import { parseDebugEnv, matchesFilter, getLevelForName } from "../src/filter.ts"

describe("parseDebugEnv", () => {
	it("returns empty array for undefined", () => {
		expect(parseDebugEnv(undefined)).toEqual([])
	})

	it("returns empty array for empty string", () => {
		expect(parseDebugEnv("")).toEqual([])
	})

	it("parses single pattern", () => {
		const matchers = parseDebugEnv("foo")
		expect(matchers).toHaveLength(1)
		expect(matchers[0].pattern).toBe("foo")
	})

	it("parses comma-separated patterns", () => {
		const matchers = parseDebugEnv("foo,bar,baz")
		expect(matchers).toHaveLength(3)
	})

	it("parses space-separated patterns", () => {
		const matchers = parseDebugEnv("foo bar baz")
		expect(matchers).toHaveLength(3)
	})

	it("parses hierarchical patterns", () => {
		const matchers = parseDebugEnv("app:db:query")
		expect(matchers).toHaveLength(1)
		expect(matchers[0].pattern).toBe("app:db:query")
	})

	it("sorts by specificity (more specific first)", () => {
		const matchers = parseDebugEnv("*,foo,foo:bar,foo:bar:baz")
		expect(matchers[0].pattern).toBe("foo:bar:baz")
		expect(matchers[1].pattern).toBe("foo:bar")
		expect(matchers[2].pattern).toBe("foo")
		expect(matchers[3].pattern).toBe("*")
	})
})

describe("matchesFilter", () => {
	it("returns true when no matchers", () => {
		expect(matchesFilter("anything", [])).toBe(true)
	})

	it("matches exact pattern", () => {
		const matchers = parseDebugEnv("foo")
		expect(matchesFilter("foo", matchers)).toBe(true)
		expect(matchesFilter("bar", matchers)).toBe(false)
	})

	it("matches wildcard pattern", () => {
		const matchers = parseDebugEnv("*")
		expect(matchesFilter("anything", matchers)).toBe(true)
	})

	it("matches hierarchical wildcard", () => {
		const matchers = parseDebugEnv("app:*")
		expect(matchesFilter("app:db", matchers)).toBe(true)
		expect(matchesFilter("app:db:query", matchers)).toBe(true)
		expect(matchesFilter("other:db", matchers)).toBe(false)
	})

	it("matches exact hierarchical pattern", () => {
		const matchers = parseDebugEnv("app:db:query")
		expect(matchesFilter("app:db:query", matchers)).toBe(true)
		expect(matchesFilter("app:db", matchers)).toBe(false)
		expect(matchesFilter("app:db:other", matchers)).toBe(false)
	})

	it("handles negation patterns", () => {
		const matchers = parseDebugEnv("*,-app:internal")
		expect(matchesFilter("app:public", matchers)).toBe(true)
		expect(matchesFilter("app:internal", matchers)).toBe(false)
	})

	it("more specific pattern wins", () => {
		const matchers = parseDebugEnv("-app:*,app:db")
		expect(matchesFilter("app:cache", matchers)).toBe(false)
		expect(matchesFilter("app:db", matchers)).toBe(true)
	})
})

describe("getLevelForName", () => {
	it("returns trace when matches filter", () => {
		const matchers = parseDebugEnv("app:*")
		expect(getLevelForName("app:db", matchers)).toBe("trace")
	})

	it("returns default level when does not match filter", () => {
		const matchers = parseDebugEnv("app:*")
		expect(getLevelForName("other:db", matchers)).toBe("info")
	})

	it("returns default level when no matchers", () => {
		expect(getLevelForName("anything", [])).toBe("info")
	})

	it("respects custom default level", () => {
		const matchers = parseDebugEnv("app:*")
		expect(getLevelForName("other:db", matchers, "warn")).toBe("warn")
	})
})
