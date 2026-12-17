// Le « cerveau » partagé avec la page web : route.js + sim.js, exécutés par JavaScriptCore.
import Foundation
import JavaScriptCore

struct Route {
    var name: String
    var n: Int
    var length: Double
    var x: [Float], z: [Float], e: [Float], grade: [Float], head: [Float]
}

final class Core {
    let ctx: JSContext
    private let br: JSValue

    init() {
        ctx = JSContext()!
        ctx.exceptionHandler = { _, e in print("[JS] erreur :", e?.toString() ?? "?") }
        let log: @convention(block) (String) -> Void = { print("[JS]", $0) }
        ctx.setObject(log, forKeyedSubscript: "__log" as NSString)
        ctx.evaluateScript("var console = { log: function(){ __log(Array.prototype.join.call(arguments, ' ')); } }; console.warn = console.error = console.log;")
        if let url = Bundle.main.url(forResource: "core", withExtension: "js"),
           let src = try? String(contentsOf: url, encoding: .utf8) {
            ctx.evaluateScript(src, withSourceURL: url)
        } else {
            print("core.js introuvable")
        }
        br = ctx.objectForKeyedSubscript("BR")
    }

    func loadRoute(json: String) -> Route? {
        guard let r = br.invokeMethod("routeFromJSON", withArguments: [json]), r.isObject else { return nil }
        func f(_ k: String) -> [Float] { floats(r.objectForKeyedSubscript(k)) }
        return Route(name: r.objectForKeyedSubscript("name").toString() ?? "Parcours",
                     n: Int(r.objectForKeyedSubscript("n").toInt32()),
                     length: r.objectForKeyedSubscript("length").toDouble(),
                     x: f("x"), z: f("z"), e: f("e"), grade: f("grade"), head: f("head"))
    }

    /// Copie rapide d'un Float32Array JavaScript.
    private func floats(_ v: JSValue?) -> [Float] {
        guard let v = v else { return [] }
        let c = ctx.jsGlobalContextRef
        var exc: JSValueRef? = nil
        guard let obj = JSValueToObject(c, v.jsValueRef, &exc) else { return [] }
        let n = JSObjectGetTypedArrayLength(c, obj, &exc)
        guard n > 0, let p = JSObjectGetTypedArrayBytesPtr(c, obj, &exc) else { return [] }
        let base = p.assumingMemoryBound(to: Float.self)
        return Array(UnsafeBufferPointer(start: base, count: n))
    }

    func setMass(_ m: Double) { br.invokeMethod("setMass", withArguments: [m]) }
    func setPos(_ s: Double) { br.invokeMethod("setPos", withArguments: [s]) }

    struct Step { var v, s, x, e, z, grade, head, up: Double }
    func step(dt: Double, power: Double) -> Step {
        let a = (br.invokeMethod("step", withArguments: [dt, power])?.toArray() as? [Double]) ?? Array(repeating: 0, count: 8)
        let g = { (i: Int) in i < a.count ? a[i] : 0 }
        return Step(v: g(0), s: g(1), x: g(2), e: g(3), z: g(4), grade: g(5), head: g(6), up: g(7))
    }
    func sample(_ s: Double) -> (x: Double, e: Double, z: Double, grade: Double, head: Double) {
        let a = (br.invokeMethod("sample", withArguments: [s])?.toArray() as? [Double]) ?? [0, 0, 0, 0, 0]
        return (a[0], a[1], a[2], a[3], a[4])
    }
}
