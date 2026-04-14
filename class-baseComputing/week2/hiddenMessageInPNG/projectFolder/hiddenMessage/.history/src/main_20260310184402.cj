package hiddenMessage
import std.convert.*
import std.core.*


foreign func load_test_image(): Int32 
foreign func get_width(): Int32
foreign func get_height(): Int32 
foreign func get_red_val(x: Int32, y: Int32): Int32 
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

main(): Int64 {
    unsafe{//内存安全豁免区声明。由于调⽤的外部C函数不受仓颉编译器的内存安全检查管控，必须显式包裹在unsafe 块中。
        let success=load_test_image()
        if(success==0){
            println("读取失败！请检查图片文件是否存在。")
            return 1
        }
    }

    let w=unsafe{get_width()}
    let h=unsafe{get_height()}

    var message=""
    var charCode:UInt32=0
    var bitCount=0

    for(y in 0..h){
        for(x in 0..w){
            let r=unsafe{get_red_val(x,y)}
            let lsb=UInt32(r&1)

            charCode=charCode*2+lsb
            bitCount+=1
            if(bitCount==8){
                if(charCode==0){
                    println("\n破译成功！最终密码是：\n${message}\n")
                    unsafe{free_image()}
                    return 0
                }

                message+=Rune(charCode).toString()
                charCode=0
                bitCount=0
            }
        }
    }
    unsafe{free_image()}
    return 0
    return 0
}