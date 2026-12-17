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
    private func scan() {
        var s: [CBUUID] = []
        if want.contains("trainer") && trainer == nil { s.append(Bluetooth.FTMS) }
        if want.contains("heart") && heart == nil { s.append(Bluetooth.HR) }
        if !s.isEmpty { central?.scanForPeripherals(withServices: s, options: nil) }
    }

    func centralManagerDidUpdateState(_ c: CBCentralManager) {
        switch c.state {
        case .poweredOn: scan()
        case .unauthorized: setStatus(trainer: "Bluetooth refusé (Réglages)", heart: "Bluetooth refusé (Réglages)")
        case .unsupported: setStatus(trainer: "Bluetooth indisponible", heart: "Bluetooth indisponible")
        default: break
        }
    }

    func centralManager(_ c: CBCentralManager, didDiscover p: CBPeripheral, advertisementData ad: [String: Any], rssi: NSNumber) {
        let svcs = (ad[CBAdvertisementDataServiceUUIDsKey] as? [CBUUID]) ?? []
        let name = p.name ?? (ad[CBAdvertisementDataLocalNameKey] as? String) ?? "appareil"
        if svcs.contains(Bluetooth.FTMS), want.contains("trainer"), trainer == nil {
            trainer = p; p.delegate = self; c.connect(p); setStatus(trainer: "connexion à \(name)…")
        } else if svcs.contains(Bluetooth.HR), want.contains("heart"), heart == nil {
            heart = p; p.delegate = self; c.connect(p); setStatus(heart: "connexion à \(name)…")
        }
        if (trainer != nil || !want.contains("trainer")) && (heart != nil || !want.contains("heart")) { c.stopScan() }
    }

    func centralManager(_ c: CBCentralManager, didConnect p: CBPeripheral) {
        p.discoverServices([Bluetooth.FTMS, Bluetooth.HR])
    }
    func centralManager(_ c: CBCentralManager, didDisconnectPeripheral p: CBPeripheral, error: Error?) {
        if p == trainer {
            trainerConnected = false; controlPoint = nil; power = 0; cadence = 0
            setStatus(trainer: "reconnexion…"); c.connect(p)       // reconnexion automatique
        } else if p == heart {
            heartRate = 0; setStatus(heart: "reconnexion…"); c.connect(p)
        }
    }
    func centralManager(_ c: CBCentralManager, didFailToConnect p: CBPeripheral, error: Error?) {
        if p == trainer { trainer = nil; setStatus(trainer: "échec, réessayer") }
        if p == heart { heart = nil; setStatus(heart: "échec, réessayer") }
    }

    func peripheral(_ p: CBPeripheral, didDiscoverServices error: Error?) {
        for s in p.services ?? [] {
            if s.uuid == Bluetooth.FTMS { p.discoverCharacteristics([Bluetooth.BIKE_DATA, Bluetooth.CONTROL], for: s) }
            if s.uuid == Bluetooth.HR { p.discoverCharacteristics([Bluetooth.HR_MEAS], for: s) }
        }
    }
    func peripheral(_ p: CBPeripheral, didDiscoverCharacteristicsFor s: CBService, error: Error?) {
        for ch in s.characteristics ?? [] {
            switch ch.uuid {
            case Bluetooth.BIKE_DATA, Bluetooth.HR_MEAS: p.setNotifyValue(true, for: ch)
            case Bluetooth.CONTROL:
                controlPoint = ch
                p.setNotifyValue(true, for: ch)
                p.writeValue(Data([0x00]), for: ch, type: .withResponse)   // demande de contrôle
                p.writeValue(Data([0x07]), for: ch, type: .withResponse)   // départ
            default: break
            }
        }
        if s.uuid == Bluetooth.FTMS {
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
        } else if ch.uuid == Bluetooth.HR_MEAS {
            heartRate = b[0] & 1 != 0 ? u16(1) : Int(b[1])
            lastHr = Date()
        }
    }

    /// Pente envoyée au home-trainer au plus une fois par seconde, si elle a changé.
    func setGrade(_ g: Double) {
        if Date().timeIntervalSince(lastData) > 3 { power = 0; cadence = 0 }
        if heart != nil && Date().timeIntervalSince(lastHr) > 5 { heartRate = 0 }
        guard trainerConnected, let cp = controlPoint, let p = trainer else { return }
        let eff = g * difficulty
        if let s = sentGrade, Date().timeIntervalSince(lastGradeSend) < 1 || abs(eff - s) < 0.001 { return }
        lastGradeSend = Date(); sentGrade = eff
        let grade = Int16(max(-0.2, min(0.2, eff)) * 10000)
        let gb = UInt16(bitPattern: grade)
        p.writeValue(Data([0x11, 0x00, 0x00, UInt8(gb & 0xFF), UInt8(gb >> 8), 40, 51]), for: cp, type: .withResponse)
    }
}
