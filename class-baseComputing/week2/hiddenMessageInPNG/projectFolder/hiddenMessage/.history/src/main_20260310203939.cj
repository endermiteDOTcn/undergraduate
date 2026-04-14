package hiddenMessage
import std.convert.*
import std.core.*
import std.collection.*


foreign func load_test_image(): Int32 
foreign func get_width(): Int32
foreign func get_height(): Int32 
foreign func get_red_val(x: Int32, y: Int32): Int32 
foreign func set_red_val(x: Int32, y: Int32, value: UInt32): Int32 
foreign func free_image(): Unit

func readMes(): Int64 {
    unsafe {
        let success = load_test_image()
        if (success == 0) {
            println("Unable to read. No such file exist.")
            return 1
        }
        let w = get_width()
        let h = get_height()
        var message = ""
        var charCode: UInt32 = 0
        var bitCount = 0
        for(y in 0..h) {
            for(x in 0..w) {
                let r = get_red_val(x, y)
                let lsb = UInt32(r & 1)
                charCode = charCode * 2 + lsb
                bitCount += 1
                if(bitCount == 8) {
                    if(charCode == 0) {
                        println("Decrypt success! Code: ")
                        println(message)
                        free_image()
                        return 0
                    }
                    //message += String(Array<Rune>([Rune(charCode)]))
                    message += String(Array<Rune>(1, repeat: Rune(charCode)))
                    charCode = 0
                    bitCount = 0
                }
            }
        }
        free_image()
        return 0
    }
}

func setMes(mes: ArrayList<Rune>): Int64 {
    unsafe {
        let success = load_test_image()
        if (success == 0) {
            println("Unable to read. No such file exist.")
            return 1
        }
        let w = get_width()
        let h = get_height()
        var bitCount = 0
        var index = 0
        var codeCache = Array<UInt32>(8, repeat: 0)
        for(y in 0..h) {
            for(x in 0..w) {
                /*let r = get_red_val(x, y)
                let lsb = UInt32(r & 1)
                charCode = charCode * 2 + lsb
                bitCount += 1
                if(bitCount == 8) {
                    if(charCode == 0) {
                        println("Decrypt success! Code: ")
                        println(message)
                        free_image()
                        return 0
                    }
                    //message += String(Array<Rune>([Rune(charCode)]))
                    message += String(Array<Rune>(1, repeat: Rune(charCode)))
                    charCode = 0
                    bitCount = 0
                }*/
                var r: UInt32 = UInt32(get_red_val(x, y))
                if(UInt32(r & 1) == 1) {
                    r -= 1
                }
                set_red_val(x, y, r)
                if(index >= mes.size) {
                    continue
                }
                let charCode : UInt32 = UInt32(mes[index])
                if(bitCount == 0) {
                    for(z in 0..7) {
                        codeCache[7 - z] = charCode % 2
                    }
                }
                if(codeCache[bitCount] == 1) {
                    r += 1;
                }
                set_red_val(x, y, r)
                bitCount += 1
                if(bitCount == 8) {bitCount = 0}
            }
        }
        println("success!")
        free_image()
        return 0
    }
}

main(): Int64 {
    println("enter 1 to decrypt, enter 2 to encrypt:")
    let modeInputString: String = readln()
    let modeInput: Int64 = Int64.parse(modeInputString)
    if(modeInput == 1) {
        //println("test1")
        readMes()
    } else if(modeInput == 2) {
        println("key down your message:")
        var mesInput = ArrayList<Rune>(readln().toRuneArray())
        setMes(mesInput)
    }
    return 0
}