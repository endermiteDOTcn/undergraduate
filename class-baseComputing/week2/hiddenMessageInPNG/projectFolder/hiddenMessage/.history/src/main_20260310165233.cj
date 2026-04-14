package hiddenMessage
import std.convert.*
import std.core.*


foreign func load_test_image(): Int32 
foreign func get_width(): Int32
foreign func get_height(): Int32 
foreign func get_red_val(x: Int32, y: Int32): Int32 
foreign func free_image(): Unit

func readMes(): Unit {

}

main(): Int64 {
    let modeInputString: String = readln()
    let modeInput: Int64 = Int64.parse(modeInputString)
    if(modeInput == 1) {
        println("test1")
        
    }
    return 0
}