// Home-trainer (FTMS 0x1826) et ceinture cardio (0x180D) en CoreBluetooth.
// Même protocole que src/bluetooth.js de la page : données 0x2AD2, pilotage 0x2AD9 (0x00 contrôle, 0x07 départ,
// 0x11 simulation : vent, pente en 0,01 %, Crr, CdA).
import Foundation
import CoreBluetooth

final class Bluetooth: NSObject, ObservableObject, CBCentralManagerDelegate, CBPeripheralDelegate {
    static let shared = Bluetooth()

    @Published var trainerStatus = "non connecté"
    @Published var heartStatus = "non connectée"
    private(set) var trainerConnected = false
    private(set) var power = 0, cadence = 0, heartRate = 0
    private var lastData = Date.distantPast, lastHr = Date.distantPast

    private var central: CBCentralManager?
    private var trainer: CBPeripheral?, heart: CBPeripheral?
    private var controlPoint: CBCharacteristic?
    private var want: Set<String> = []
    private var lastGradeSend = Date.distantPast
    private var sentGrade: Double? = nil
    var difficulty = 1.0

    static let FTMS = CBUUID(string: "1826"), HR = CBUUID(string: "180D")
    static let BIKE_DATA = CBUUID(string: "2AD2"), CONTROL = CBUUID(string: "2AD9"), HR_MEAS = CBUUID(string: "2A37")
    // Tacx FE-C over BLE (messages ANT+ FE-C transportés en Bluetooth), comme src/bluetooth.js
    static let FEC = CBUUID(string: "6E40FEC1-B5A3-F393-E0A9-E50E24DCCA9E")
    static let FEC_RX = CBUUID(string: "6E40FEC2-B5A3-F393-E0A9-E50E24DCCA9E"), FEC_TX = CBUUID(string: "6E40FEC3-B5A3-F393-E0A9-E50E24DCCA9E")
    private var fecTx: CBCharacteristic?
    private var seen: [UUID: String] = [:]
    private var scanStart = Date()
    static func trainerName(_ n: String) -> Bool { n.range(of: "^(tacx|neo|kickr|wahoo kickr|direto|suito|flux|elite|saris|h3|zwift hub|noza|xplova|wattbike)", options: [.regularExpression, .caseInsensitive]) != nil }
    static func heartName(_ n: String) -> Bool { n.range(of: "(tickr|hrm|heart|polar h|h10|h9|cardio|garmin hr|coospo|magene h|wahoo hr)", options: [.regularExpression, .caseInsensitive]) != nil }

    private func ensureCentral() {
        if central == nil { central = CBCentralManager(delegate: self, queue: DispatchQueue(label: "bt")) }
        else if central?.state == .poweredOn { scan() }
    }
    func connectTrainer() { want.insert("trainer"); setStatus(trainer: "recherche…"); ensureCentral() }
    func connectHeart() { want.insert("heart"); setStatus(heart: "recherche…"); ensureCentral() }

    private func setStatus(trainer t: String? = nil, heart h: String? = nil) {
        DispatchQueue.main.async {
            if let t = t { self.trainerStatus = t }
            if let h = h { self.heartStatus = h }
        }
    }
    // Recherche de TOUS les appareils (sans filtre) : le Neo 2T peut n'annoncer que le service Tacx FE-C,
    // et certains appareils ne mettent leurs services que dans la réponse de scan. Tri par services puis par nom.
    private func scan() {
        let need = (want.contains("trainer") && trainer == nil) || (want.contains("heart") && heart == nil)
        guard need, let c = central else { return }
        if !c.isScanning { seen = [:]; scanStart = Date() }
        c.scanForPeripherals(withServices: nil, options: [CBCentralManagerScanOptionAllowDuplicatesKey: true])
        DispatchQueue.main.asyncAfter(deadline: .now() + 20) { [weak self] in self?.scanReport() }
    }
    private func scanReport() {
        guard let c = central, c.isScanning, Date().timeIntervalSince(scanStart) >= 19 else { return }
        let names = Array(Set(seen.values)).sorted().prefix(4).joined(separator: ", ")
        let info = seen.isEmpty ? "aucun appareil Bluetooth vu" : "\(seen.count) appareil(s) vu(s) : \(names)"
        if want.contains("trainer") && trainer == nil { setStatus(trainer: "introuvable (\(info)) · réessayer") }
        if want.contains("heart") && heart == nil { setStatus(heart: "introuvable (\(info)) · réessayer") }
        c.stopScan()
        if trainer == nil { want.remove("trainer") }
        if heart == nil { want.remove("heart") }
    }

    func centralManagerDidUpdateState(_ c: CBCentralManager) {
        switch c.state {
        case .poweredOn: scan()
        case .unauthorized: setStatus(trainer: "Bluetooth refusé (Réglages)", heart: "Bluetooth refusé (Réglages)")
        case .unsupported: setStatus(trainer: "Bluetooth indisponible", heart: "Bluetooth indisponible")
        case .poweredOff: setStatus(trainer: "Bluetooth éteint", heart: "Bluetooth éteint")
        default: break
        }
    }

    func centralManager(_ c: CBCentralManager, didDiscover p: CBPeripheral, advertisementData ad: [String: Any], rssi: NSNumber) {
        let svcs = ((ad[CBAdvertisementDataServiceUUIDsKey] as? [CBUUID]) ?? []) + ((ad[CBAdvertisementDataOverflowServiceUUIDsKey] as? [CBUUID]) ?? [])
        let name = (ad[CBAdvertisementDataLocalNameKey] as? String) ?? p.name ?? ""
        if !name.isEmpty { seen[p.identifier] = name } else if seen[p.identifier] == nil { seen[p.identifier] = "sans nom" }
        if p == trainer || p == heart { return }
        let isTrainer = svcs.contains(Bluetooth.FTMS) || svcs.contains(Bluetooth.FEC) || Bluetooth.trainerName(name)
        let isHeart = !isTrainer && (svcs.contains(Bluetooth.HR) || Bluetooth.heartName(name))
        if isTrainer, want.contains("trainer"), trainer == nil {
            trainer = p; p.delegate = self; c.connect(p); setStatus(trainer: "connexion à \(name.isEmpty ? "home-trainer" : name)…")
        } else if isHeart, want.contains("heart"), heart == nil {
            heart = p; p.delegate = self; c.connect(p); setStatus(heart: "connexion à \(name.isEmpty ? "ceinture" : name)…")
        }
        if (trainer != nil || !want.contains("trainer")) && (heart != nil || !want.contains("heart")) { c.stopScan() }
    }

    func centralManager(_ c: CBCentralManager, didConnect p: CBPeripheral) {
        p.discoverServices([Bluetooth.FTMS, Bluetooth.FEC, Bluetooth.HR])
    }
    func centralManager(_ c: CBCentralManager, didDisconnectPeripheral p: CBPeripheral, error: Error?) {
        if p == trainer {
            trainerConnected = false; controlPoint = nil; fecTx = nil; power = 0; cadence = 0
            setStatus(trainer: "reconnexion…"); c.connect(p)       // reconnexion automatique
        } else if p == heart {
            heartRate = 0; setStatus(heart: "reconnexion…"); c.connect(p)
        }
    }
    func centralManager(_ c: CBCentralManager, didFailToConnect p: CBPeripheral, error: Error?) {
        if p == trainer { trainer = nil; setStatus(trainer: "échec, réessayer"); scan() }
        if p == heart { heart = nil; setStatus(heart: "échec, réessayer"); scan() }
    }

    func peripheral(_ p: CBPeripheral, didDiscoverServices error: Error?) {
        let list = p.services ?? []
        let hasFtms = list.contains { $0.uuid == Bluetooth.FTMS }
        // pris pour un home-trainer mais c'est une ceinture (ou l'inverse) : on corrige
        if p == trainer, !hasFtms, !list.contains(where: { $0.uuid == Bluetooth.FEC }) {
            trainer = nil; setStatus(trainer: "recherche…")
            if list.contains(where: { $0.uuid == Bluetooth.HR }), heart == nil, want.contains("heart") { heart = p } else { central?.cancelPeripheralConnection(p) }
            scan()
        }
        for s in list {
            if s.uuid == Bluetooth.FTMS, p == trainer { p.discoverCharacteristics([Bluetooth.BIKE_DATA, Bluetooth.CONTROL], for: s) }
            if s.uuid == Bluetooth.FEC, p == trainer, !hasFtms { p.discoverCharacteristics([Bluetooth.FEC_RX, Bluetooth.FEC_TX], for: s) }
            if s.uuid == Bluetooth.HR, p == heart { p.discoverCharacteristics([Bluetooth.HR_MEAS], for: s) }
        }
        if p == heart, !list.contains(where: { $0.uuid == Bluetooth.HR }) {
            heart = nil; central?.cancelPeripheralConnection(p); setStatus(heart: "recherche…"); scan()
        }
    }
    func peripheral(_ p: CBPeripheral, didDiscoverCharacteristicsFor s: CBService, error: Error?) {
        for ch in s.characteristics ?? [] {
            switch ch.uuid {
            case Bluetooth.BIKE_DATA, Bluetooth.HR_MEAS, Bluetooth.FEC_RX: p.setNotifyValue(true, for: ch)
            case Bluetooth.FEC_TX: fecTx = ch
            case Bluetooth.CONTROL:
                controlPoint = ch
                p.setNotifyValue(true, for: ch)
                p.writeValue(Data([0x00]), for: ch, type: .withResponse)   // demande de contrôle
                p.writeValue(Data([0x07]), for: ch, type: .withResponse)   // départ
            default: break
            }
        }
        if s.uuid == Bluetooth.FTMS || s.uuid == Bluetooth.FEC {
            trainerConnected = true; sentGrade = nil
            setStatus(trainer: "connecté : \(p.name ?? "home-trainer")")
        }
        if s.uuid == Bluetooth.HR { setStatus(heart: "connectée : \(p.name ?? "ceinture")") }
    }
    func peripheral(_ p: CBPeripheral, didUpdateValueFor ch: CBCharacteristic, error: Error?) {
        guard let v = ch.value, v.count >= 2 else { return }
        let b = [UInt8](v)
        func u16(_ o: Int) -> Int { o + 1 < b.count ? Int(b[o]) | Int(b[o + 1]) << 8 : 0 }
        if ch.uuid == Bluetooth.BIKE_DATA {
            let flags = u16(0); var o = 2
            if flags & 0x1 == 0 { o += 2 }                       // vitesse instantanée
            if flags & 0x2 != 0 { o += 2 }
            if flags & 0x4 != 0 { cadence = u16(o) / 2; o += 2 }
            if flags & 0x8 != 0 { o += 2 }
            if flags & 0x10 != 0 { o += 3 }
            if flags & 0x20 != 0 { o += 2 }
            if flags & 0x40 != 0 { power = max(0, Int(Int16(truncatingIfNeeded: u16(o)))); o += 2 }
            if flags & 0x80 != 0 { o += 2 }
            if flags & 0x100 != 0 { o += 5 }
            if flags & 0x200 != 0, o < b.count, heart == nil { heartRate = Int(b[o]) }
            lastData = Date()
        } else if ch.uuid == Bluetooth.FEC_RX {
            guard b.count >= 12, b[0] == 0xA4 else { return }
            let o = 4
            if b[o] == 0x19 {
                cadence = b[o + 2] == 0xFF ? 0 : Int(b[o + 2])
                let w = Int(b[o + 5]) | (Int(b[o + 6] & 0x0F) << 8); power = w == 0xFFF ? 0 : w
                lastData = Date()
            } else if b[o] == 0x10 {
                if heart == nil, b[o + 6] != 0, b[o + 6] != 0xFF { heartRate = Int(b[o + 6]) }
                lastData = Date()
            }
        } else if ch.uuid == Bluetooth.HR_MEAS {
            heartRate = b[0] & 1 != 0 ? u16(1) : Int(b[1])
            lastHr = Date()
        }
    }

    /// Pente envoyée au home-trainer au plus une fois par seconde, si elle a changé.
    func setGrade(_ g: Double) {
        if Date().timeIntervalSince(lastData) > 3 { power = 0; cadence = 0 }
        if heart != nil && Date().timeIntervalSince(lastHr) > 5 { heartRate = 0 }
        guard trainerConnected, let p = trainer, controlPoint != nil || fecTx != nil else { return }
        let eff = g * difficulty
        if let s = sentGrade, Date().timeIntervalSince(lastGradeSend) < 1 || abs(eff - s) < 0.001 { return }
        lastGradeSend = Date(); sentGrade = eff
        let grade = Int16(max(-0.2, min(0.2, eff)) * 10000)
        if controlPoint == nil, let tx = fecTx {          // FE-C page 51 « Track Resistance » : pente + 200 % en 0,01 %, Crr 0,004
            let g2 = UInt16(Int(grade) + 20000)
            var m: [UInt8] = [0xA4, 0x09, 0x4F, 0x05, 0x33, 0xFF, 0xFF, 0xFF, 0xFF, UInt8(g2 & 0xFF), UInt8(g2 >> 8), 80]
            m.append(m.reduce(0, ^))
            p.writeValue(Data(m), for: tx, type: tx.properties.contains(.writeWithoutResponse) ? .withoutResponse : .withResponse)
            return
        }
        guard let cp = controlPoint else { return }
        let gb = UInt16(bitPattern: grade)
        p.writeValue(Data([0x11, 0x00, 0x00, UInt8(gb & 0xFF), UInt8(gb >> 8), 40, 51]), for: cp, type: .withResponse)
    }
}
