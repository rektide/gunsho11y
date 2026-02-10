import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { createPinoPlugin, pluginId } from "../src/index.ts"

describe("createPinoPlugin", () => {
	const originalEnv = process.env.DEBUG

	beforeEach(() => {
		delete process.env.DEBUG
	})

	afterEach(() => {
		if (originalEnv !== undefined) {
			process.env.DEBUG = originalEnv
		} else {
			delete process.env.DEBUG
		}
	})

	it("creates a plugin with correct id", () => {
		const plugin = createPinoPlugin()
		expect(plugin.id).toBe(pluginId)
	})

	it("creates extension with logger and getLogger", async () => {
		const plugin = createPinoPlugin()
		const extension = await plugin.extension!.factory({} as never, {} as never)

		expect(extension.logger).toBeDefined()
		expect(typeof extension.getLogger).toBe("function")
		expect(typeof extension.addRedactions).toBe("function")
	})

	it("getLogger returns child logger with name", async () => {
		const plugin = createPinoPlugin()
		const extension = await plugin.extension!.factory({} as never, {} as never)

		const child = extension.getLogger("app:db")
		expect(child).toBeDefined()
	})

	it("getLogger caches child loggers", async () => {
		const plugin = createPinoPlugin()
		const extension = await plugin.extension!.factory({} as never, {} as never)

		const child1 = extension.getLogger("app:db")
		const child2 = extension.getLogger("app:db")
		expect(child1).toBe(child2)
	})

	it("respects debug option", async () => {
		const plugin = createPinoPlugin({ debug: "app:*" })
		const extension = await plugin.extension!.factory({} as never, {} as never)

		const matched = extension.getLogger("app:db")
		const unmatched = extension.getLogger("other:db")

		expect(matched.level).toBe("trace")
		expect(unmatched.level).toBe("info")
	})

	it("respects DEBUG env var", async () => {
		process.env.DEBUG = "app:*"

		const plugin = createPinoPlugin()
		const extension = await plugin.extension!.factory({} as never, {} as never)

		const matched = extension.getLogger("app:db")
		const unmatched = extension.getLogger("other:db")

		expect(matched.level).toBe("trace")
		expect(unmatched.level).toBe("info")
	})

	it("accepts custom levels", async () => {
		const plugin = createPinoPlugin({
			customLevels: { audit: 35 },
		})
		const extension = await plugin.extension!.factory({} as never, {} as never)

		expect(extension.logger.levels.values.audit).toBe(35)
	})

	it("accepts redactions", async () => {
		const plugin = createPinoPlugin({
			redactions: ["password", "secret"],
		})
		const extension = await plugin.extension!.factory({} as never, {} as never)

		expect(extension.logger).toBeDefined()
	})

	it("addRedactions adds to redaction list", async () => {
		const plugin = createPinoPlugin({
			redactions: ["password"],
		})
		const extension = await plugin.extension!.factory({} as never, {} as never)

		extension.addRedactions(["token"])
		expect(extension.logger).toBeDefined()
	})
})
