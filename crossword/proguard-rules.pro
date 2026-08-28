# ML Kit loads its digital-ink recognition pieces reflectively through Play Services.
-keep class com.google.mlkit.** { *; }
-dontwarn com.google.mlkit.**
