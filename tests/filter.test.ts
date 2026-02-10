import { describe, it, expect } from "vitest"
import { parseDebugEnv, matchesFilter, getLevelForName, getMatchingFilter } from "../src/filter.ts"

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

	it("parses pipe-delimited level", () => {
		const matchers = parseDebugEnv("app:db|debug")
		expect(matchers).toHaveLength(1)
		expect(matchers[0].pattern).toBe("app:db")
		expect(matchers[0].level).toBe("debug")
	})

	it("parses multiple patterns with levels", () => {
		const matchers = parseDebugEnv("app:*|warn,http:*|debug,telemetry|trace")
		expect(matchers).toHaveLength(3)
		const appMatcher = matchers.find((m) => m.pattern === "app:*")
		const httpMatcher = matchers.find((m) => m.pattern === "http:*")
		const telemetryMatcher = matchers.find((m) => m.pattern === "telemetry")
		expect(appMatcher?.level).toBe("warn")
		expect(httpMatcher?.level).toBe("debug")
		expect(telemetryMatcher?.level).toBe("trace")
	})

	it("handles patterns without level (no pipe)", () => {
		const matchers = parseDebugEnv("app:db")
		expect(matchers[0].level).toBeUndefined()
	})

	it("handles mixed patterns with and without levels", () => {
		const matchers = parseDebugEnv("app:*|debug,http:*")
		const appMatcher = matchers.find((m) => m.pattern === "app:*")
		const httpMatcher = matchers.find((m) => m.pattern === "http:*")
		expect(appMatcher?.level).toBe("debug")
		expect(httpMatcher?.level).toBeUndefined()
	})

	it("handles negation with level", () => {
		const matchers = parseDebugEnv("-app:internal|warn")
		expect(matchers[0].pattern).toBe("-app:internal")
		expect(matchers[0].level).toBe("warn")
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

	it("returns specified level when pattern has pipe-delimited level", () => {
		const matchers = parseDebugEnv("app:*|debug")
		expect(getLevelForName("app:db", matchers)).toBe("debug")
	})

	it("returns trace when pattern matches but has no level", () => {
		const matchers = parseDebugEnv("app:*")
		expect(getLevelForName("app:db", matchers)).toBe("trace")
	})

	it("uses most specific pattern level", () => {
		const matchers = parseDebugEnv("app:*|warn,app:db|debug")
		expect(getLevelForName("app:db", matchers)).toBe("debug")
		expect(getLevelForName("app:cache", matchers)).toBe("warn")
	})
})

describe("getMatchingFilter", () => {
	it("returns undefined when no matchers", () => {
		expect(getMatchingFilter("anything", [])).toBeUndefined()
	})

	it("returns matching filter", () => {
		const matchers = parseDebugEnv("app:*|debug")
		const match = getMatchingFilter("app:db", matchers)
		expect(match?.pattern).toBe("app:*")
		expect(match?.level).toBe("debug")
	})

	it("returns undefined when negation wins", () => {
		const matchers = parseDebugEnv("*,-app:internal")
		expect(getMatchingFilter("app:internal", matchers)).toBeUndefined()
	})

	it("returns most specific match", () => {
		const matchers = parseDebugEnv("*|info,app:*|warn,app:db|debug")
		const match = getMatchingFilter("app:db", matchers)
		expect(match?.pattern).toBe("app:db")
		expect(match?.level).toBe("debug")
	})
})
