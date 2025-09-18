import React, { useState } from 'react';
import { Download, Eye, EyeOff, Lock, Unlock, CheckCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCanvas } from '@/context/context';
import { FabricImage } from 'fabric';

export function SteganographyControls({ project }) {
  const { canvasEditor, processingMessage, setProcessingMessage } = useCanvas();
  const [activeMode, setActiveMode] = useState('encode');
  const [message, setMessage] = useState('');
  const [password, setPassword] = useState('');
  const [extractedMessage, setExtractedMessage] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Get the main image object from canvas (same as background removal)
  const getMainImage = () => {
    if (!canvasEditor) return null;
    const objects = canvasEditor.getObjects();
    return objects.find((obj) => obj.type === "image") || null;
  };

  // Simple encryption/decryption using password
  const encryptMessage = (text, pass) => {
    if (!pass) return text;
    let result = '';
    for (let i = 0; i < text.length; i++) {
      result += String.fromCharCode(text.charCodeAt(i) ^ pass.charCodeAt(i % pass.length));
    }
    return result;
  };

  const decryptMessage = (text, pass) => {
    return encryptMessage(text, pass); // XOR is symmetric
  };

  // Convert string to binary
  const stringToBinary = (str) => {
    return str.split('').map(char => 
      char.charCodeAt(0).toString(2).padStart(8, '0')
    ).join('');
  };

  // Convert binary to string
  const binaryToString = (binary) => {
    const chars = binary.match(/.{8}/g) || [];
    return chars.map(byte => String.fromCharCode(parseInt(byte, 2))).join('');
  };

  // Create a canvas from the main image for pixel manipulation
  const createImageCanvas = async (fabricImage) => {
    return new Promise((resolve) => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      
      // Get the original image element from fabric image
      const imgElement = fabricImage.getElement();
      
      canvas.width = imgElement.naturalWidth || imgElement.width;
      canvas.height = imgElement.naturalHeight || imgElement.height;
      
      ctx.drawImage(imgElement, 0, 0);
      resolve({ canvas, ctx });
    });
  };

  // Encode message into the main image
  const encodeMessage = async () => {
    const mainImage = getMainImage();
    if (!mainImage) {
      alert('No image found on canvas. Please add an image first.');
      return;
    }

    if (!message.trim()) {
      alert('Please enter a message to hide');
      return;
    }

    setProcessingMessage('Hiding message in image...');

    try {
      // Create a working canvas from the image
      const { canvas, ctx } = await createImageCanvas(mainImage);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const pixels = imageData.data;

      // Encrypt message if password provided
      const finalMessage = password ? encryptMessage(message, password) : message;
      
      // Add delimiter to mark end of message
      const messageWithDelimiter = finalMessage + '###END###';
      const binaryMessage = stringToBinary(messageWithDelimiter);

      // Check if image can hold the message
      const maxCapacity = Math.floor(pixels.length / 4) * 3; // 3 bits per pixel (RGB)
      if (binaryMessage.length > maxCapacity) {
        alert('Message too long for this image. Try a shorter message.');
        setProcessingMessage(null);
        return;
      }

      // Embed binary message into LSBs of RGB values
      let messageIndex = 0;
      for (let i = 0; i < pixels.length && messageIndex < binaryMessage.length; i += 4) {
        // Skip alpha channel, only use RGB
        for (let j = 0; j < 3 && messageIndex < binaryMessage.length; j++) {
          const bit = parseInt(binaryMessage[messageIndex]);
          pixels[i + j] = (pixels[i + j] & 0xFE) | bit; // Clear LSB and set new bit
          messageIndex++;
        }
      }

      // Put the modified image data back
      ctx.putImageData(imageData, 0, 0);

      // Create new fabric image from the modified canvas
      const dataUrl = canvas.toDataURL();
      const newFabricImage = await FabricImage.fromURL(dataUrl, {
        crossOrigin: "anonymous",
      });

      // Store the current properties before removing the old image
      const currentProps = {
        left: mainImage.left,
        top: mainImage.top,
        scaleX: mainImage.scaleX,
        scaleY: mainImage.scaleY,
        angle: mainImage.angle,
        originX: mainImage.originX,
        originY: mainImage.originY,
      };

      // Remove the old image and add the new one
      canvasEditor.remove(mainImage);
      newFabricImage.set(currentProps);
      canvasEditor.add(newFabricImage);

      // Update coordinates and render
      newFabricImage.setCoords();
      canvasEditor.setActiveObject(newFabricImage);
      canvasEditor.calcOffset();
      canvasEditor.requestRenderAll();

      alert('Message hidden successfully in the image!');
    } catch (error) {
      console.error('Error hiding message:', error);
      alert('Error hiding message: ' + error.message);
    }

    setProcessingMessage(null);
  };

  // Decode message from the main image
  const decodeMessage = async () => {
    const mainImage = getMainImage();
    if (!mainImage) {
      alert('No image found on canvas. Please add an image first.');
      return;
    }

    setProcessingMessage('Extracting hidden message...');

    try {
      // Create a working canvas from the image
      const { canvas, ctx } = await createImageCanvas(mainImage);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const pixels = imageData.data;

      let binaryMessage = '';
      
      // Extract LSBs from RGB values
      for (let i = 0; i < pixels.length; i += 4) {
        for (let j = 0; j < 3; j++) {
          binaryMessage += (pixels[i + j] & 1).toString();
        }
      }

      // Convert binary to string
      const extractedText = binaryToString(binaryMessage);
      
      // Find the delimiter
      const delimiterIndex = extractedText.indexOf('###END###');
      if (delimiterIndex === -1) {
        alert('No hidden message found in this image');
        setExtractedMessage('');
        setProcessingMessage(null);
        return;
      }

      let finalMessage = extractedText.substring(0, delimiterIndex);
      
      // Decrypt if password provided
      if (password) {
        try {
          finalMessage = decryptMessage(finalMessage, password);
        } catch (error) {
          alert('Failed to decrypt. Check your password.');
          setProcessingMessage(null);
          return;
        }
      }

      setExtractedMessage(finalMessage);
      alert('Hidden message extracted successfully!');
    } catch (error) {
      console.error('Error extracting message:', error);
      alert('Error extracting message: ' + error.message);
      setExtractedMessage('');
    }

    setProcessingMessage(null);
  };

  // Download the current image
  const downloadImage = () => {
    const mainImage = getMainImage();
    if (!mainImage) {
      alert('No image found to download');
      return;
    }

    // Convert the canvas to data URL and download
    const dataUrl = canvasEditor.toDataURL({
      format: 'png',
      quality: 1
    });
    
    const link = document.createElement('a');
    link.download = 'steganography-image.png';
    link.href = dataUrl;
    link.click();
  };

  if (!canvasEditor) {
    return (
      <div className="p-4">
        <p className="text-white/70 text-sm">Canvas not ready</p>
      </div>
    );
  }

  const mainImage = getMainImage();

  return (
    <div className="space-y-6">
      {/* Image Status */}
      <div className={`p-3 rounded-lg border flex items-center gap-2 ${
        mainImage 
          ? 'bg-green-900/30 border-green-600/50 text-green-100' 
          : 'bg-yellow-900/30 border-yellow-600/50 text-yellow-100'
      }`}>
        {mainImage ? (
          <>
            <CheckCircle size={16} />
            <span className="text-sm">Image ready for steganography</span>
          </>
        ) : (
          <>
            <Eye size={16} />
            <span className="text-sm">Please add an image to the canvas first</span>
          </>
        )}
      </div>

      {/* Mode Toggle */}
      <div className="flex bg-slate-700 rounded-lg p-1">
        <button
          onClick={() => setActiveMode('encode')}
          className={`flex-1 py-2 px-4 rounded-md font-medium transition-colors flex items-center justify-center gap-2 ${
            activeMode === 'encode'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-white/70 hover:text-white'
          }`}
        >
          <EyeOff size={16} />
          Hide Message
        </button>
        <button
          onClick={() => setActiveMode('decode')}
          className={`flex-1 py-2 px-4 rounded-md font-medium transition-colors flex items-center justify-center gap-2 ${
            activeMode === 'decode'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-white/70 hover:text-white'
          }`}
        >
          <Eye size={16} />
          Extract Message
        </button>
      </div>

      {/* Encode Mode */}
      {activeMode === 'encode' && (
        <div className="space-y-4">
          {/* Message Input */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-white">
              Secret Message
            </label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Enter your secret message..."
              className="w-full h-24 p-3 bg-slate-800 border border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none text-white placeholder-white/50"
            />
            <div className="text-xs text-white/50">
              Characters: {message.length}
            </div>
          </div>

          {/* Password Input */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-white">
              Password 
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password for encryption..."
                className="w-full p-3 bg-slate-800 border border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-white placeholder-white/50 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 transform -translate-y-1/2 text-white/60 hover:text-white"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2">
            <Button
              onClick={encodeMessage}
              disabled={processingMessage || !mainImage || !message.trim()}
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Lock size={16} className="mr-2" />
              {processingMessage ? 'Hiding...' : 'Hide Message'}
            </Button>
            <Button
              onClick={downloadImage}
              disabled={!mainImage}
              variant="outline"
              className="flex-1"
            >
              <Download size={16} className="mr-2" />
              Download
            </Button>
          </div>
        </div>
      )}

      {/* Decode Mode */}
      {activeMode === 'decode' && (
        <div className="space-y-4">
          {/* Password Input */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-white">
              Password (If encrypted)
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password if message was encrypted..."
                className="w-full p-3 bg-slate-800 border border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-white placeholder-white/50 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 transform -translate-y-1/2 text-white/60 hover:text-white"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {/* Extract Button */}
          <Button
            onClick={decodeMessage}
            disabled={processingMessage || !mainImage}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white"
          >
            <Unlock size={16} className="mr-2" />
            {processingMessage ? 'Extracting...' : 'Extract Hidden Message'}
          </Button>

          {/* Extracted Message */}
          {extractedMessage && (
            <div className="space-y-2">
              <label className="block text-sm font-medium text-white">
                Extracted Message
              </label>
              <div className="p-4 bg-green-900/30 border border-green-600/50 rounded-lg">
                <div className="flex items-start gap-2">
                  <CheckCircle size={16} className="text-green-400 mt-0.5 flex-shrink-0" />
                  <p className="text-green-100 whitespace-pre-wrap break-words">{extractedMessage}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {!mainImage && (
        <p className="text-xs text-amber-400 text-center">
          Please add an image to the canvas first to use steganography features
        </p>
      )}
    </div>
  );
}